import bcrypt from 'bcryptjs';
import { pool } from './db.js';

const importConfigs = {
  student: {
    headers: [
      'username',
      'password',
      'role',
      'is_active',
      'student_number',
      'name',
      'email',
      'program',
    ],
    identifierColumn: 'student_number',
    extraColumn: 'program',
    table: 'students',
  },
  teacher: {
    headers: [
      'username',
      'password',
      'role',
      'is_active',
      'staff_number',
      'name',
      'email',
      'department',
    ],
    identifierColumn: 'staff_number',
    extraColumn: 'department',
    table: 'teachers',
  },
};

class ImportValidationError extends Error {
  constructor(message, error) {
    super(message);
    this.name = 'ImportValidationError';
    this.status = 400;
    this.error = error;
  }
}

function fail(line, columns, message) {
  throw new ImportValidationError('CSV validation failed', {
    line,
    columns,
    message,
  });
}

function splitCsvLine(line) {
  const values = [];
  let current = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (character === ',' && !inQuotes) {
      values.push(current);
      current = '';
      continue;
    }

    current += character;
  }

  if (inQuotes) {
    throw new Error('Unclosed quoted value');
  }

  values.push(current);
  return values;
}

function parseCsvText(csvText, role) {
  const config = importConfigs[role];
  const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/);

  if (lines.length === 0 || (lines.length === 1 && lines[0].trim() === '')) {
    fail(1, config.headers, 'CSV file is empty.');
  }

  let headerValues;
  try {
    headerValues = splitCsvLine(lines[0]).map((value) => value.trim());
  } catch {
    fail(1, config.headers, 'Invalid CSV header row.');
  }

  const headersMatch =
    headerValues.length === config.headers.length &&
    headerValues.every((value, index) => value === config.headers[index]);

  if (!headersMatch) {
    fail(1, config.headers, `Expected headers: ${config.headers.join(', ')}`);
  }

  const rows = [];

  for (let index = 1; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const lineNumber = index + 1;

    if (rawLine.trim() === '') {
      continue;
    }

    let values;
    try {
      values = splitCsvLine(rawLine).map((value) => value.trim());
    } catch {
      fail(lineNumber, config.headers, 'Invalid CSV quoting.');
    }

    if (values.length !== config.headers.length) {
      fail(lineNumber, config.headers, 'Row has an unexpected number of columns.');
    }

    rows.push({
      lineNumber,
      values,
    });
  }

  if (rows.length === 0) {
    fail(2, config.headers, 'CSV file does not contain any data rows.');
  }

  return rows.map((row) => {
    const record = { lineNumber: row.lineNumber };
    config.headers.forEach((header, index) => {
      record[header] = row.values[index];
    });
    return record;
  });
}

function parseBooleanValue(value, lineNumber) {
  if (value === '') {
    return true;
  }

  if (['true', '1'].includes(value.toLowerCase())) {
    return true;
  }

  if (['false', '0'].includes(value.toLowerCase())) {
    return false;
  }

  fail(lineNumber, ['is_active'], 'is_active must be one of true, false, 1, or 0.');
}

function validateEmail(email, lineNumber) {
  if (!email) {
    return null;
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    fail(lineNumber, ['email'], 'email must be a valid email address.');
  }

  return email;
}

async function loadExistingSets(client, role) {
  const config = importConfigs[role];
  const [usernamesResult, emailsResult, identifiersResult] = await Promise.all([
    client.query('select username from users'),
    client.query(`
      select email from students where email is not null
      union
      select email from teachers where email is not null
    `),
    client.query(
      `select ${config.identifierColumn} as identifier from ${config.table} where ${config.identifierColumn} is not null`,
    ),
  ]);

  return {
    usernames: new Set(usernamesResult.rows.map((row) => row.username)),
    emails: new Set(emailsResult.rows.map((row) => row.email)),
    identifiers: new Set(identifiersResult.rows.map((row) => row.identifier)),
  };
}

async function normalizeRows(client, role, csvText) {
  const config = importConfigs[role];
  const rows = parseCsvText(csvText, role);
  const existing = await loadExistingSets(client, role);
  const seenUsernames = new Set();
  const seenEmails = new Set();
  const seenIdentifiers = new Set();

  return rows.map((row) => {
    const username = row.username.trim();
    const password = row.password.trim();
    const roleValue = row.role.trim();
    const identifier = row[config.identifierColumn].trim();
    const name = row.name.trim();
    const email = validateEmail(row.email.trim(), row.lineNumber);
    const extraValue = row[config.extraColumn].trim() || null;
    const missingColumns = [];

    if (!username) {
      missingColumns.push('username');
    }
    if (!password) {
      missingColumns.push('password');
    }
    if (!roleValue) {
      missingColumns.push('role');
    }
    if (!identifier) {
      missingColumns.push(config.identifierColumn);
    }
    if (!name) {
      missingColumns.push('name');
    }

    if (missingColumns.length > 0) {
      fail(row.lineNumber, missingColumns, 'Missing required value.');
    }

    if (roleValue !== role) {
      fail(row.lineNumber, ['role'], `role must be "${role}".`);
    }

    if (seenUsernames.has(username) || existing.usernames.has(username)) {
      fail(row.lineNumber, ['username'], 'username must be unique.');
    }

    if (seenIdentifiers.has(identifier) || existing.identifiers.has(identifier)) {
      fail(row.lineNumber, [config.identifierColumn], `${config.identifierColumn} must be unique.`);
    }

    if (email && (seenEmails.has(email) || existing.emails.has(email))) {
      fail(row.lineNumber, ['email'], 'email must be unique.');
    }

    seenUsernames.add(username);
    seenIdentifiers.add(identifier);
    if (email) {
      seenEmails.add(email);
    }

    return {
      username,
      password,
      role: roleValue,
      isActive: parseBooleanValue(row.is_active.trim(), row.lineNumber),
      identifier,
      name,
      email,
      extraValue,
    };
  });
}

async function insertRows(client, role, rows) {
  const config = importConfigs[role];
  let insertedCount = 0;

  for (const row of rows) {
    const passwordHash = await bcrypt.hash(row.password, 10);

    const userResult = await client.query(
      `
        insert into users (username, password_hash, role, is_active)
        values ($1, $2, $3, $4)
        returning id
      `,
      [row.username, passwordHash, role, row.isActive],
    );

    const userId = userResult.rows[0].id;

    if (role === 'student') {
      await client.query(
        `
          insert into students (user_id, student_number, name, email, program)
          values ($1, $2, $3, $4, $5)
        `,
        [userId, row.identifier, row.name, row.email, row.extraValue],
      );
    } else {
      await client.query(
        `
          insert into teachers (user_id, staff_number, name, email, department)
          values ($1, $2, $3, $4, $5)
        `,
        [userId, row.identifier, row.name, row.email, row.extraValue],
      );
    }

    insertedCount += 1;
  }

  return insertedCount;
}

export async function importUsersFromCsvText({ role, csvText }) {
  const client = await pool.connect();

  try {
    await client.query('begin');
    const rows = await normalizeRows(client, role, csvText);
    const insertedCount = await insertRows(client, role, rows);
    await client.query('commit');
    return insertedCount;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function isImportValidationError(error) {
  return error instanceof ImportValidationError;
}
