import 'dotenv/config';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import { randomBytes, createHash } from 'node:crypto';
import { access, mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { allowedReportExtensions, allowedReportMimeTypes, corsOrigin, isProduction, maxReportFileSizeBytes, port, sessionCookieName, sessionLifetimeMs, uploadDir } from './config.js';
import { checkDatabase, pool } from './db.js';
import { AppError } from './errors.js';
import { importUsersFromCsvText, isImportValidationError } from './imports.js';
import { normalizeFinalGrade, normalizePositiveInteger } from './validators.js';

await mkdir(uploadDir, { recursive: true });

const app = express();

function asyncHandler(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

function parseCookies(header = '') {
  return header
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((cookies, part) => {
      const separatorIndex = part.indexOf('=');
      if (separatorIndex === -1) {
        return cookies;
      }

      const key = part.slice(0, separatorIndex);
      const value = part.slice(separatorIndex + 1);
      cookies[key] = decodeURIComponent(value);
      return cookies;
    }, {});
}

function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function createSessionToken() {
  return randomBytes(32).toString('hex');
}

function setSessionCookie(response, token) {
  response.cookie(sessionCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isProduction,
    expires: new Date(Date.now() + sessionLifetimeMs),
  });
}

function clearSessionCookie(response) {
  response.clearCookie(sessionCookieName, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isProduction,
  });
}

function ensureRoleProfile(user, roleKey) {
  const profileId = roleKey === 'student' ? user.studentId : user.teacherId;

  if (!profileId) {
    throw new AppError(403, `The current ${roleKey} account is not linked to a ${roleKey} profile.`);
  }

  return profileId;
}

function mapReportMetadata(record, type) {
  const prefix = type === 'progress' ? 'progress' : 'final';
  const reportId = record[`${prefix}ReportId`];

  if (!reportId) {
    return null;
  }

  return {
    id: reportId,
    type,
    originalName: record[`${prefix}ReportName`],
    fileSize: Number(record[`${prefix}ReportSize`]),
    mimeType: record[`${prefix}ReportMimeType`],
    firstUploadedAt: record[`${prefix}FirstUploadedAt`],
    uploadedAt: record[`${prefix}UploadedAt`],
  };
}

function deriveStatusBadges(record) {
  const badges = [];

  if (!record.assignment) {
    badges.push('unassigned');
  } else {
    badges.push('assigned');
  }

  if (record.reports.progress) {
    badges.push('progress_uploaded');
  }

  if (record.reports.final) {
    badges.push('final_uploaded');
    if (!record.assignment?.isFinalized) {
      badges.push('ready_to_grade');
    }
  }

  if (record.assignment?.isFinalized) {
    badges.push('finalized');
  }

  return badges;
}

function mapStudentRecord(row) {
  const assignment = row.assignment_id
    ? {
        id: Number(row.assignment_id),
        teacherId: Number(row.teacher_id),
        teacherName: row.teacher_name,
        teacherUsername: row.teacher_username,
        teacherStaffNumber: row.teacher_staff_number,
        finalGrade: row.final_grade === null ? null : Number(row.final_grade),
        isFinalized: row.is_finalized,
        finalizedAt: row.finalized_at,
      }
    : null;

  const record = {
    studentId: Number(row.student_id),
    userId: Number(row.user_id),
    username: row.student_username,
    isActive: row.student_is_active,
    studentNumber: row.student_number,
    name: row.student_name,
    email: row.student_email,
    program: row.program,
    assignment,
    reports: {
      progress: mapReportMetadata(
        {
          progressReportId: row.progress_report_id ? Number(row.progress_report_id) : null,
          progressReportName: row.progress_original_name,
          progressReportSize: row.progress_file_size,
          progressReportMimeType: row.progress_mime_type,
          progressFirstUploadedAt: row.progress_first_uploaded_at,
          progressUploadedAt: row.progress_uploaded_at,
        },
        'progress',
      ),
      final: mapReportMetadata(
        {
          finalReportId: row.final_report_id ? Number(row.final_report_id) : null,
          finalReportName: row.final_original_name,
          finalReportSize: row.final_file_size,
          finalReportMimeType: row.final_mime_type,
          finalFirstUploadedAt: row.final_first_uploaded_at,
          finalUploadedAt: row.final_uploaded_at,
        },
        'final',
      ),
    },
  };

  record.statuses = deriveStatusBadges(record);

  return record;
}

function matchesStatus(record, status) {
  return !status || record.statuses.includes(status);
}

function buildSummary(records) {
  return {
    totalStudents: records.length,
    unassignedStudents: records.filter((record) => !record.assignment).length,
    progressUploadedStudents: records.filter((record) => Boolean(record.reports.progress)).length,
    finalUploadedStudents: records.filter((record) => Boolean(record.reports.final)).length,
    finalizedRecords: records.filter((record) => Boolean(record.assignment?.isFinalized)).length,
  };
}

function mapUserSummary(user) {
  return {
    id: Number(user.id),
    username: user.username,
    role: user.role,
  };
}

function mapAssignmentRow(row) {
  return {
    id: Number(row.id),
    studentId: Number(row.student_id),
    teacherId: Number(row.teacher_id),
    finalGrade: row.final_grade === null ? null : Number(row.final_grade),
    isFinalized: row.is_finalized,
    finalizedAt: row.finalized_at,
  };
}

async function fetchStudentRecords(db, { teacherId = null, studentUserId = null, studentIds = null } = {}) {
  const conditions = [];
  const values = [];

  if (teacherId !== null) {
    values.push(teacherId);
    conditions.push(`a.teacher_id = $${values.length}`);
  }

  if (studentUserId !== null) {
    values.push(studentUserId);
    conditions.push(`su.id = $${values.length}`);
  }

  if (studentIds !== null) {
    values.push(studentIds);
    conditions.push(`s.id = any($${values.length}::bigint[])`);
  }

  const whereClause = conditions.length > 0 ? `where ${conditions.join(' and ')}` : '';

  const result = await db.query(
    `
      select
        s.id as student_id,
        s.user_id,
        s.student_number,
        s.name as student_name,
        s.email as student_email,
        s.program,
        su.username as student_username,
        su.is_active as student_is_active,
        a.id as assignment_id,
        a.teacher_id,
        a.final_grade,
        a.is_finalized,
        a.finalized_at,
        t.name as teacher_name,
        t.staff_number as teacher_staff_number,
        tu.username as teacher_username,
        pr.id as progress_report_id,
        pr.original_name as progress_original_name,
        pr.mime_type as progress_mime_type,
        pr.file_size as progress_file_size,
        pr.first_uploaded_at as progress_first_uploaded_at,
        pr.uploaded_at as progress_uploaded_at,
        fr.id as final_report_id,
        fr.original_name as final_original_name,
        fr.mime_type as final_mime_type,
        fr.file_size as final_file_size,
        fr.first_uploaded_at as final_first_uploaded_at,
        fr.uploaded_at as final_uploaded_at
      from students s
      join users su on su.id = s.user_id
      left join assignments a on a.student_id = s.id
      left join teachers t on t.id = a.teacher_id
      left join users tu on tu.id = t.user_id
      left join reports pr on pr.student_id = s.id and pr.type = 'progress'
      left join reports fr on fr.student_id = s.id and fr.type = 'final'
      ${whereClause}
      order by s.name asc, s.id asc
    `,
    values,
  );

  return result.rows.map(mapStudentRecord);
}

async function requireAuth(request, _response, next) {
  try {
    const cookies = parseCookies(request.headers.cookie);
    const rawToken = cookies[sessionCookieName];

    if (!rawToken) {
      throw new AppError(401, 'Authentication required.');
    }

    const tokenHash = hashSessionToken(rawToken);
    const result = await pool.query(
      `
        select
          s.id as session_id,
          s.user_id,
          s.expires_at,
          u.username,
          u.role,
          u.is_active,
          st.id as student_id,
          t.id as teacher_id
        from sessions s
        join users u on u.id = s.user_id
        left join students st on st.user_id = u.id
        left join teachers t on t.user_id = u.id
        where s.token_hash = $1
      `,
      [tokenHash],
    );

    if (result.rowCount === 0) {
      throw new AppError(401, 'Authentication required.');
    }

    const session = result.rows[0];
    const expiresAt = new Date(session.expires_at);

    if (!session.is_active || expiresAt <= new Date()) {
      await pool.query('delete from sessions where id = $1', [session.session_id]).catch(() => {});
      throw new AppError(401, 'Authentication required.');
    }

    await pool.query('update sessions set last_seen_at = now() where id = $1', [session.session_id]);

    request.authUser = {
      id: Number(session.user_id),
      username: session.username,
      role: session.role,
      studentId: session.student_id === null ? null : Number(session.student_id),
      teacherId: session.teacher_id === null ? null : Number(session.teacher_id),
      sessionId: Number(session.session_id),
    };

    next();
  } catch (error) {
    next(error);
  }
}

function requireRole(role) {
  return (request, _response, next) => {
    if (!request.authUser) {
      next(new AppError(401, 'Authentication required.'));
      return;
    }

    if (request.authUser.role !== role) {
      next(new AppError(403, 'You do not have permission to perform this action.'));
      return;
    }

    next();
  };
}

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

const reportUpload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => {
      callback(null, uploadDir);
    },
    filename: (_request, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${Date.now()}-${randomBytes(8).toString('hex')}${extension}`);
    },
  }),
  limits: { fileSize: maxReportFileSizeBytes },
  fileFilter: (_request, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const mimeTypeAllowed = allowedReportMimeTypes.has(file.mimetype);
    const extensionAllowed = allowedReportExtensions.has(extension);

    if (!mimeTypeAllowed || !extensionAllowed) {
      callback(new AppError(400, 'Only PDF, DOC, and DOCX files are allowed.'));
      return;
    }

    callback(null, true);
  },
});

app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  }),
);
app.use(express.json());

app.get('/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.get(
  '/health/db',
  asyncHandler(async (_request, response) => {
    const ok = await checkDatabase();
    response.json({ status: ok ? 'ok' : 'error' });
  }),
);

app.post(
  '/auth/login',
  asyncHandler(async (request, response) => {
    const username = typeof request.body.username === 'string' ? request.body.username.trim() : '';
    const password = typeof request.body.password === 'string' ? request.body.password : '';

    if (!username || !password) {
      throw new AppError(400, 'username and password are required.');
    }

    const result = await pool.query(
      'select id, username, password_hash, role, is_active from users where username = $1',
      [username],
    );

    if (result.rowCount === 0) {
      throw new AppError(401, 'Invalid username or password.');
    }

    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches || !user.is_active) {
      throw new AppError(401, 'Invalid username or password.');
    }

    await pool.query('delete from sessions where expires_at <= now()').catch(() => {});

    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + sessionLifetimeMs);

    await pool.query(
      `
        insert into sessions (user_id, token_hash, expires_at, last_seen_at)
        values ($1, $2, $3, now())
      `,
      [user.id, hashSessionToken(token), expiresAt],
    );

    setSessionCookie(response, token);
    response.json({ user: mapUserSummary(user) });
  }),
);

app.get(
  '/auth/me',
  requireAuth,
  asyncHandler(async (request, response) => {
    response.json({ user: mapUserSummary(request.authUser) });
  }),
);

app.post(
  '/auth/logout',
  asyncHandler(async (request, response) => {
    const cookies = parseCookies(request.headers.cookie);
    const rawToken = cookies[sessionCookieName];

    if (rawToken) {
      await pool.query('delete from sessions where token_hash = $1', [hashSessionToken(rawToken)]);
    }

    clearSessionCookie(response);
    response.status(204).send();
  }),
);

app.get(
  '/admin/students',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (request, response) => {
    const assignmentStatus = request.query.assignmentStatus;

    if (
      assignmentStatus !== undefined &&
      assignmentStatus !== 'assigned' &&
      assignmentStatus !== 'unassigned'
    ) {
      throw new AppError(400, 'assignmentStatus must be assigned or unassigned.');
    }

    let students = await fetchStudentRecords(pool);

    if (assignmentStatus === 'assigned') {
      students = students.filter((record) => Boolean(record.assignment));
    } else if (assignmentStatus === 'unassigned') {
      students = students.filter((record) => !record.assignment);
    }

    response.json({ students });
  }),
);

app.get(
  '/admin/teachers',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (_request, response) => {
    const result = await pool.query(
      `
        select
          t.id,
          t.user_id,
          u.username,
          u.is_active,
          t.staff_number,
          t.name,
          t.email,
          t.department,
          count(a.student_id) as assigned_student_count
        from teachers t
        join users u on u.id = t.user_id
        left join assignments a on a.teacher_id = t.id
        group by t.id, t.user_id, u.username, u.is_active, t.staff_number, t.name, t.email, t.department
        order by t.name asc, t.id asc
      `,
    );

    response.json({
      teachers: result.rows.map((row) => ({
        id: Number(row.id),
        userId: Number(row.user_id),
        username: row.username,
        isActive: row.is_active,
        staffNumber: row.staff_number,
        name: row.name,
        email: row.email,
        department: row.department,
        assignedStudentCount: Number(row.assigned_student_count),
      })),
    });
  }),
);

app.post(
  '/admin/import/students',
  requireAuth,
  requireRole('admin'),
  csvUpload.single('file'),
  asyncHandler(async (request, response) => {
    if (!request.file) {
      throw new AppError(400, 'CSV file is required.');
    }

    const insertedCount = await importUsersFromCsvText({
      role: 'student',
      csvText: request.file.buffer.toString('utf8'),
    });

    response.status(201).json({ insertedCount });
  }),
);

app.post(
  '/admin/import/teachers',
  requireAuth,
  requireRole('admin'),
  csvUpload.single('file'),
  asyncHandler(async (request, response) => {
    if (!request.file) {
      throw new AppError(400, 'CSV file is required.');
    }

    const insertedCount = await importUsersFromCsvText({
      role: 'teacher',
      csvText: request.file.buffer.toString('utf8'),
    });

    response.status(201).json({ insertedCount });
  }),
);

app.post(
  '/admin/assignments',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (request, response) => {
    const teacherId = normalizePositiveInteger(request.body.teacherId, 'teacherId');
    const rawStudentIds = Array.isArray(request.body.studentIds) ? request.body.studentIds : null;

    if (!rawStudentIds || rawStudentIds.length === 0) {
      throw new AppError(400, 'studentIds must contain at least one student id.');
    }

    const studentIds = [...new Set(rawStudentIds.map((value) => normalizePositiveInteger(value, 'studentId')))];
    const client = await pool.connect();

    try {
      await client.query('begin');

      const teacherResult = await client.query('select id from teachers where id = $1', [teacherId]);
      if (teacherResult.rowCount === 0) {
        throw new AppError(404, 'Teacher not found.');
      }

      const students = await fetchStudentRecords(client, { studentIds });
      if (students.length !== studentIds.length) {
        throw new AppError(404, 'One or more selected students were not found.');
      }

      const finalizedStudent = students.find((student) => student.assignment?.isFinalized);
      if (finalizedStudent) {
        throw new AppError(409, 'Finalized students cannot be reassigned.');
      }

      const updateResult = await client.query(
        `
          insert into assignments (student_id, teacher_id)
          select student_id, $2
          from unnest($1::bigint[]) as student_id
          on conflict (student_id) do update
          set teacher_id = excluded.teacher_id
          where assignments.is_finalized = false
          returning id, student_id, teacher_id, final_grade, is_finalized, finalized_at
        `,
        [studentIds, teacherId],
      );

      if (updateResult.rowCount !== studentIds.length) {
        throw new AppError(409, 'Finalized students cannot be reassigned.');
      }

      await client.query('commit');

      response.json({
        updatedCount: updateResult.rowCount,
        assignments: updateResult.rows.map(mapAssignmentRow),
      });
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }),
);

app.get(
  '/admin/overview',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (request, response) => {
    const teacherId = request.query.teacherId
      ? normalizePositiveInteger(request.query.teacherId, 'teacherId')
      : null;
    const status = request.query.status;
    const validStatuses = [
      'unassigned',
      'assigned',
      'progress_uploaded',
      'final_uploaded',
      'ready_to_grade',
      'finalized',
    ];

    if (status !== undefined && !validStatuses.includes(status)) {
      throw new AppError(400, 'Invalid status filter.');
    }

    const teacherFilteredRows = await fetchStudentRecords(pool, { teacherId });
    const summary = buildSummary(teacherFilteredRows);
    const rows = status
      ? teacherFilteredRows.filter((record) => matchesStatus(record, status))
      : teacherFilteredRows;

    response.json({ summary, rows });
  }),
);

app.get(
  '/student/me',
  requireAuth,
  requireRole('student'),
  asyncHandler(async (request, response) => {
    ensureRoleProfile(request.authUser, 'student');
    const students = await fetchStudentRecords(pool, { studentUserId: request.authUser.id });

    if (students.length === 0) {
      throw new AppError(404, 'Student profile not found.');
    }

    response.json({ student: students[0] });
  }),
);

app.post(
  '/student/reports',
  requireAuth,
  requireRole('student'),
  reportUpload.single('file'),
  asyncHandler(async (request, response) => {
    if (!request.file) {
      throw new AppError(400, 'Report file is required.');
    }

    const cleanupUpload = async () => {
      await unlink(request.file.path).catch(() => {});
    };

    try {
      const type = typeof request.body.type === 'string' ? request.body.type.trim() : '';
      if (type !== 'progress' && type !== 'final') {
        throw new AppError(400, 'type must be either progress or final.');
      }

      ensureRoleProfile(request.authUser, 'student');
      const students = await fetchStudentRecords(pool, { studentUserId: request.authUser.id });
      if (students.length === 0) {
        throw new AppError(404, 'Student profile not found.');
      }

      const student = students[0];
      const client = await pool.connect();

      try {
        await client.query('begin');

        const assignmentResult = await client.query(
          'select id, is_finalized from assignments where student_id = $1 for update',
          [student.studentId],
        );
        if (assignmentResult.rowCount === 0) {
          throw new AppError(409, 'A teacher must be assigned before report upload.');
        }
        if (assignmentResult.rows[0].is_finalized) {
          throw new AppError(409, 'Finalized records cannot be changed.');
        }

        if (type === 'final') {
          const progressResult = await client.query(
            'select id from reports where student_id = $1 and type = $2',
            [student.studentId, 'progress'],
          );
          if (progressResult.rowCount === 0) {
            throw new AppError(409, 'A progress report must be uploaded before the final report.');
          }
        }

        const previousPathResult = await client.query(
          'select file_path from reports where student_id = $1 and type = $2 for update',
          [student.studentId, type],
        );
        const previousFilePath =
          previousPathResult.rowCount > 0
            ? previousPathResult.rows[0].file_path
            : null;

        const reportResult = await client.query(
          `
            insert into reports (
              student_id,
              type,
              original_name,
              stored_name,
              file_path,
              mime_type,
              file_size,
              uploaded_at
            )
            values ($1, $2, $3, $4, $5, $6, $7, now())
            on conflict (student_id, type) do update
            set
              original_name = excluded.original_name,
              stored_name = excluded.stored_name,
              file_path = excluded.file_path,
              mime_type = excluded.mime_type,
              file_size = excluded.file_size,
              uploaded_at = excluded.uploaded_at
            returning id, student_id, type, original_name, mime_type, file_size, first_uploaded_at, uploaded_at
          `,
          [
            student.studentId,
            type,
            request.file.originalname,
            request.file.filename,
            request.file.path,
            request.file.mimetype,
            request.file.size,
          ],
        );

        if (type === 'final') {
          await client.query(
            'update assignments set final_grade = null where student_id = $1 and is_finalized = false',
            [student.studentId],
          );
        }

        await client.query('commit');

        if (previousFilePath && previousFilePath !== request.file.path) {
          await unlink(previousFilePath).catch(() => {});
        }

        const uploaded = reportResult.rows[0];
        response.json({
          report: {
            id: Number(uploaded.id),
            studentId: Number(uploaded.student_id),
            type: uploaded.type,
            originalName: uploaded.original_name,
            mimeType: uploaded.mime_type,
            fileSize: Number(uploaded.file_size),
            firstUploadedAt: uploaded.first_uploaded_at,
            uploadedAt: uploaded.uploaded_at,
          },
        });
      } catch (error) {
        await client.query('rollback').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      await cleanupUpload();
      throw error;
    }
  }),
);

async function loadTeacherAssignment(db, studentId, teacherId, { lock = false } = {}) {
  const result = await db.query(
    `
      select
        a.id,
        a.student_id,
        a.teacher_id,
        a.final_grade,
        a.is_finalized,
        a.finalized_at,
        fr.id as final_report_id
      from assignments a
      left join reports fr on fr.student_id = a.student_id and fr.type = 'final'
      where a.student_id = $1 and a.teacher_id = $2
      ${lock ? 'for update of a' : ''}
    `,
    [studentId, teacherId],
  );

  return result.rows[0] || null;
}

app.get(
  '/teacher/students',
  requireAuth,
  requireRole('teacher'),
  asyncHandler(async (request, response) => {
    const teacherId = ensureRoleProfile(request.authUser, 'teacher');
    const status = request.query.status;

    if (status !== undefined && status !== 'ready_to_grade' && status !== 'finalized') {
      throw new AppError(400, 'status must be ready_to_grade or finalized.');
    }

    let students = await fetchStudentRecords(pool, { teacherId });
    if (status) {
      students = students.filter((record) => matchesStatus(record, status));
    }

    response.json({ students });
  }),
);

app.patch(
  '/teacher/students/:studentId/grade',
  requireAuth,
  requireRole('teacher'),
  asyncHandler(async (request, response) => {
    const teacherId = ensureRoleProfile(request.authUser, 'teacher');
    const studentId = normalizePositiveInteger(request.params.studentId, 'studentId');
    const finalGrade = normalizeFinalGrade(request.body.finalGrade);

    const client = await pool.connect();

    try {
      await client.query('begin');

      const assignment = await loadTeacherAssignment(client, studentId, teacherId, { lock: true });
      if (!assignment) {
        throw new AppError(404, 'Assigned student not found.');
      }
      if (!assignment.final_report_id) {
        throw new AppError(409, 'A final report must be uploaded before grading.');
      }
      if (assignment.is_finalized) {
        throw new AppError(409, 'Finalized records cannot be changed.');
      }

      const result = await client.query(
        `
          update assignments
          set final_grade = $1
          where student_id = $2 and teacher_id = $3 and is_finalized = false
          returning id, student_id, teacher_id, final_grade, is_finalized, finalized_at
        `,
        [finalGrade, studentId, teacherId],
      );

      if (result.rowCount === 0) {
        throw new AppError(409, 'Finalized records cannot be changed.');
      }

      await client.query('commit');
      response.json({ assignment: mapAssignmentRow(result.rows[0]) });
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }),
);

app.post(
  '/teacher/students/:studentId/finalize',
  requireAuth,
  requireRole('teacher'),
  asyncHandler(async (request, response) => {
    const teacherId = ensureRoleProfile(request.authUser, 'teacher');
    const studentId = normalizePositiveInteger(request.params.studentId, 'studentId');
    const client = await pool.connect();

    try {
      await client.query('begin');

      const assignment = await loadTeacherAssignment(client, studentId, teacherId, { lock: true });
      if (!assignment) {
        throw new AppError(404, 'Assigned student not found.');
      }
      if (!assignment.final_report_id) {
        throw new AppError(409, 'A final report must be uploaded before finalization.');
      }
      if (assignment.final_grade === null) {
        throw new AppError(409, 'A final grade is required before finalization.');
      }
      if (assignment.is_finalized) {
        throw new AppError(409, 'Finalized records cannot be changed.');
      }

      const result = await client.query(
        `
          update assignments
          set is_finalized = true, finalized_at = now()
          where student_id = $1 and teacher_id = $2 and is_finalized = false
          returning id, student_id, teacher_id, final_grade, is_finalized, finalized_at
        `,
        [studentId, teacherId],
      );

      if (result.rowCount === 0) {
        throw new AppError(409, 'Finalized records cannot be changed.');
      }

      await client.query('commit');
      response.json({ assignment: mapAssignmentRow(result.rows[0]) });
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }),
);

app.get(
  '/reports/:reportId/download',
  requireAuth,
  asyncHandler(async (request, response) => {
    const reportId = normalizePositiveInteger(request.params.reportId, 'reportId');

    const result = await pool.query(
      `
        select
          r.id,
          r.original_name,
          r.file_path,
          r.student_id,
          s.user_id as student_user_id,
          a.teacher_id
        from reports r
        join students s on s.id = r.student_id
        left join assignments a on a.student_id = s.id
        where r.id = $1
      `,
      [reportId],
    );

    if (result.rowCount === 0) {
      throw new AppError(404, 'Report not found.');
    }

    const report = result.rows[0];
    const { authUser } = request;
    const isAdmin = authUser.role === 'admin';
    const isStudentOwner = authUser.role === 'student' && Number(report.student_user_id) === authUser.id;
    const isAssignedTeacher =
      authUser.role === 'teacher' &&
      authUser.teacherId !== null &&
      report.teacher_id !== null &&
      Number(report.teacher_id) === authUser.teacherId;

    if (!isAdmin && !isStudentOwner && !isAssignedTeacher) {
      throw new AppError(403, 'You do not have permission to access this report.');
    }

    await access(report.file_path).catch(() => {
      throw new AppError(404, 'Stored report file was not found.');
    });

    response.download(report.file_path, report.original_name);
  }),
);

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      response.status(400).json({ message: 'Uploaded file is too large.' });
      return;
    }

    response.status(400).json({ message: error.message });
    return;
  }

  if (isImportValidationError(error)) {
    response.status(400).json({
      message: error.message,
      error: error.error,
    });
    return;
  }

  if (error instanceof AppError) {
    response.status(error.status).json({
      message: error.message,
      ...(error.details || {}),
    });
    return;
  }

  console.error(error);
  response.status(500).json({ message: 'Internal server error.' });
});

const server = app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

async function shutdown() {
  await pool.end();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
