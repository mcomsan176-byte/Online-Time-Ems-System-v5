// ============================================================================
// ระบบลงเวลาปฏิบัติงานออนไลน์ - หน่วยกู้ชีพ อบต.พลับพลาไชย
// ไฟล์: Code.gs (ฉบับรวมสมบูรณ์ครบทั้ง 5 เฟส)
// - เฟส 1: Core (GPS Haversine, ถ่ายภาพลง Drive, LockService, Setup อัตโนมัติ)
// - เฟส 2: Smart Telegram (/sendPhoto + Inline Buttons + Auto-Fallback + สรุปรายวัน)
// - เฟส 3: EMS (เวร 12 ชม. 07:01-19:00 / 19:01-06:59, หน้าที่, เช็กลิสต์รถ/อุปกรณ์, แจ้งลา, ประวัติวันนี้)
// - เฟส 4: Dashboard & Admin (PIN Hash ใน ScriptProperties, สรุปรายวัน/รายเดือน, CRUD หลังบ้าน)
// - เฟส 5: Official Report & Maintenance (รายงาน A4, Health Check, Trigger, Archive, Audit Log)
// ============================================================================

// =========================================================================
// ส่วนที่ 1: ค่าตั้งต้นพื้นฐาน (Secrets ทั้งหมดเก็บใน ScriptProperties เท่านั้น)
// =========================================================================
// หมายเหตุ: SPREADSHEET_ID และ DRIVE_FOLDER_ID เป็นค่าตั้งต้นสำหรับ Bootstrap ครั้งแรกเท่านั้น
// สามารถย้าย/เปลี่ยนได้ผ่าน ScriptProperties หรือหน้า Admin
const DEFAULT_SPREADSHEET_ID = '158RgOAxStV4kxHs72s2vlhypDKn8beaVarPI1ZSTUj8';
const DEFAULT_DRIVE_FOLDER_ID = '1i-6AJ7D7jxLiwBMK94ZUvdyKlhizbQ5o';

// ชื่อคีย์ใน PropertiesService.getScriptProperties()
const PROP_SPREADSHEET_ID = 'SPREADSHEET_ID';
const PROP_DRIVE_FOLDER_ID = 'DRIVE_FOLDER_ID';
const PROP_TELEGRAM_TOKEN = 'TELEGRAM_BOT_TOKEN';
const PROP_TELEGRAM_CHAT_ID = 'TELEGRAM_CHAT_ID';
const PROP_ADMIN_PIN_HASH = 'ADMIN_PIN_HASH';
const PROP_ADMIN_PIN_SALT = 'ADMIN_PIN_SALT';

// ชื่อแผ่นงาน (Sheet Names)
const NAME_SHEET = 'name';
const DATA_SHEET = 'data_check';
const DATA_LIST_SHEET = 'data_list';
const POSITION_CHECKLIST_SHEET = 'position_checklists';
const LEAVE_SHEET = 'leave_requests';
const AUDIT_SHEET = 'audit_logs';

// หัวตารางมาตรฐาน (รองรับข้อมูลเดิม 8 คอลัมน์ใน data_check และ 1 คอลัมน์ใน name)
const DATA_CHECK_HEADERS = [
  'วันเวลา',
  'ชื่อ-นามสกุล',
  'ประเภทการลงเวลา',
  'ละติจูด',
  'ลองจิจูด',
  'สถานะการบันทึก',
  'ลิงก์รูปถ่าย',
  'ระยะเวลาทำงาน',
  'หน้าที่ปฏิบัติงาน',
  'ระยะห่าง (เมตร)',
  'กะ/เวร',
  'เช็กลิสต์รถ/อุปกรณ์',
  'หมายเหตุ',
  'นาทีสาย',
  'แก้ไขโดย'
];

const NAME_HEADERS = [
  'ชื่อ-นามสกุล',
  'ตำแหน่ง/ชุดปฏิบัติการ',
  'หน้าที่หลัก',
  'สถานะ'
];

const LEAVE_HEADERS = [
  'วันเวลาที่บันทึก',
  'ชื่อ-นามสกุล',
  'ประเภทการลา/ราชการ',
  'วันที่เริ่ม',
  'วันที่สิ้นสุด',
  'จำนวนวัน',
  'รายละเอียด/เหตุผล',
  'ลิงก์เอกสารแนบ',
  'สถานะ',
  'หมายเหตุผู้ดูแล/เวลาดำเนินการ'
];

const AUDIT_HEADERS = [
  'วันเวลา',
  'หมวดหมู่',
  'การกระทำ',
  'เป้าหมาย',
  'รายละเอียด'
];

const POSITION_CHECKLIST_HEADERS = [
  'ตำแหน่ง',
  'รายการเช็กลิสต์ความพร้อมรถ/อุปกรณ์',
  'สถานะ'
];

const DEFAULT_POSITION_CHECKLISTS = [
  ['พขร.รถกู้ชีพ', 'ตรวจสภาพรถกู้ชีพ / ระบบเบรก / ลมยางพร้อมใช้งาน', 'ใช้งาน'],
  ['พขร.รถกู้ชีพ', 'ระดับน้ำมันเชื้อเพลิงพร้อมออกเหตุ (>75%)', 'ใช้งาน'],
  ['พขร.รถกู้ชีพ', 'ไฟไซเรน / เสียงสัญญาณฉุกเฉิน / ไฟส่องสว่างพร้อม', 'ใช้งาน'],
  ['พขร.รถกู้ชีพ', 'ความสะอาดห้องโดยสารและอุปกรณ์ประจำรถเรียบร้อย', 'ใช้งาน'],
  ['พนักงานฉุกเฉินการแพทย์ (EMT)', 'เครื่อง AED แบตเตอรี่และแผ่นแปะไฟฟ้าพร้อมใช้งาน', 'ใช้งาน'],
  ['พนักงานฉุกเฉินการแพทย์ (EMT)', 'ถังออกซิเจนหลัก-สำรองและอุปกรณ์ทางเดินหายใจพร้อม', 'ใช้งาน'],
  ['พนักงานฉุกเฉินการแพทย์ (EMT)', 'กระเป๋ายา เวชภัณฑ์ และอุปกรณ์ทำแผลครบถ้วน', 'ใช้งาน'],
  ['พนักงานฉุกเฉินการแพทย์ (EMT)', 'เครื่องวัดความดัน / เครื่องวัดออกซิเจนปลายนิ้วพร้อม', 'ใช้งาน'],
  ['อาสาสมัครกู้ชีพ (EMR)', 'เปลตัก / บอร์ดดามหลัง (KED/LSB) / เฝือกดามพร้อม', 'ใช้งาน'],
  ['อาสาสมัครกู้ชีพ (EMR)', 'อุปกรณ์ป้องกันตัว (PPE) ถุงมือ หน้ากาก เสื้อสะท้อนแสงครบ', 'ใช้งาน'],
  ['อาสาสมัครกู้ชีพ (EMR)', 'วิทยุสื่อสารและไฟฉายประจำกายพร้อมใช้งาน', 'ใช้งาน'],
  ['หัวหน้าชุดปฏิบัติการ', 'ตรวจความพร้อมกำลังพลและแผนรับเหตุประจำเวร', 'ใช้งาน'],
  ['หัวหน้าชุดปฏิบัติการ', 'ตรวจความพร้อมรถกู้ชีพและอุปกรณ์สำคัญภาพรวม', 'ใช้งาน'],
  ['หัวหน้าชุดปฏิบัติการ', 'ตรวจสอบวิทยุสื่อสารและการประสานศูนย์สั่งการ 1669', 'ใช้งาน'],
  ['เวชกรฉุกเฉิน', 'ชุดเปิดเส้นเลือด / สารน้ำ / ยาช่วยชีวิตฉุกเฉินครบถ้วน', 'ใช้งาน'],
  ['เวชกรฉุกเฉิน', 'เครื่อง AED / จอมอนิเตอร์สัญญาณชีพพร้อมใช้งาน', 'ใช้งาน'],
  ['เวชกรฉุกเฉิน', 'อุปกรณ์ช่วยหายใจขั้นสูงและชุดทำคลอดฉุกเฉินพร้อม', 'ใช้งาน'],
  ['ประจำศูนย์สั่งการ', 'วิทยุสื่อสารแม่ข่ายและช่องความถี่กู้ชีพใช้งานปกติ', 'ใช้งาน'],
  ['ประจำศูนย์สั่งการ', 'โทรศัพท์สายด่วน / สมุดบันทึกสั่งการ / ระบบรับแจ้งพร้อม', 'ใช้งาน'],
  ['ประจำศูนย์สั่งการ', 'ตรวจสอบรายชื่อชุดปฏิบัติการและรถที่พร้อมออกเหตุ', 'ใช้งาน'],
  ['ทั่วไป', 'อุปกรณ์ป้องกันตัว (PPE) ครบถ้วนพร้อมปฏิบัติงาน', 'ใช้งาน'],
  ['ทั่วไป', 'วิทยุสื่อสารและอุปกรณ์ประจำกายพร้อมใช้งาน', 'ใช้งาน']
];

// ค่าตั้งต้นของรายการตัวเลือก EMS
const DEFAULT_ROLES = [
  'พขร.รถกู้ชีพ',
  'หัวหน้าชุดปฏิบัติการ',
  'พนักงานฉุกเฉินการแพทย์ (EMT)',
  'อาสาสมัครกู้ชีพ (EMR)',
  'เวชกรฉุกเฉิน',
  'ประจำศูนย์สั่งการ'
];

const DEFAULT_LEAVE_TYPES = [
  'ลาป่วย',
  'ลากิจ',
  'ลาพักผ่อน',
  'ไปราชการ/อบรม',
  'ส่งต่อผู้ป่วยนอกพื้นที่'
];

const DEFAULT_CHECKLIST_ITEMS = [
  'รถกู้ชีพพร้อมใช้งาน/น้ำมันเพียงพอ',
  'ถังออกซิเจนและอุปกรณ์ทางเดินหายใจพร้อม',
  'เครื่อง AED / กระเป๋ายาและเวชภัณฑ์ครบ',
  'วิทยุสื่อสาร / อุปกรณ์ส่องสว่างพร้อม',
  'อุปกรณ์ป้องกันตัว (PPE) ครบถ้วน'
];

const DEFAULT_DAY_SHIFT_START = '07:01';
const DEFAULT_DAY_SHIFT_END = '19:00';
const DEFAULT_NIGHT_SHIFT_START = '19:01';
const DEFAULT_NIGHT_SHIFT_END = '06:59';
const DEFAULT_MAX_DISTANCE = 100;
const DEFAULT_GRACE_MINUTES = 15;
const DEFAULT_REPORT_HOUR = 7;

const TIMEZONE = 'Asia/Bangkok';
const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน',
  'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม',
  'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];
const THAI_DAYS = [
  'วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ',
  'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'
];

// =========================================================================
// ส่วนที่ 2: การจัดการ ScriptProperties, Secrets และความปลอดภัย PIN
// =========================================================================

function getScriptProps_() {
  return PropertiesService.getScriptProperties();
}

function getSpreadsheetId_() {
  const fromProp = (getScriptProps_().getProperty(PROP_SPREADSHEET_ID) || '').trim();
  if (fromProp) return fromProp;
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active.getId();
  } catch (ignore) {}
  return DEFAULT_SPREADSHEET_ID;
}

function getDriveFolderId_() {
  const fromProp = (getScriptProps_().getProperty(PROP_DRIVE_FOLDER_ID) || '').trim();
  return fromProp || DEFAULT_DRIVE_FOLDER_ID;
}

function getSpreadsheet_() {
  const id = getSpreadsheetId_();
  if (!id) throw new Error('ยังไม่ได้ตั้งค่า SPREADSHEET_ID ใน ScriptProperties');
  return SpreadsheetApp.openById(id);
}

function getTelegramCredentials_() {
  const props = getScriptProps_();
  return {
    token: (props.getProperty(PROP_TELEGRAM_TOKEN) || '').trim(),
    chatId: (props.getProperty(PROP_TELEGRAM_CHAT_ID) || '').trim()
  };
}

function computePinHash_(pin, salt) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(salt) + ':' + String(pin),
    Utilities.Charset.UTF_8
  );
  return bytes.map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function safeEquals_(a, b) {
  const strA = String(a || '');
  const strB = String(b || '');
  if (strA.length !== strB.length) return false;
  let diff = 0;
  for (let i = 0; i < strA.length; i++) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function storeAdminPinHash_(plainPin) {
  const cleaned = String(plainPin || '').trim();
  if (cleaned.length < 4 || cleaned.length > 20) {
    throw new Error('รหัส PIN ต้องมีความยาว 4-20 ตัวอักษร');
  }
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const hash = computePinHash_(cleaned, salt);
  getScriptProps_().setProperties({
    [PROP_ADMIN_PIN_SALT]: salt,
    [PROP_ADMIN_PIN_HASH]: hash
  });
}

function isAdminPinConfigured_() {
  const props = getScriptProps_();
  return Boolean(props.getProperty(PROP_ADMIN_PIN_HASH) && props.getProperty(PROP_ADMIN_PIN_SALT));
}

function isPinRateLimited_() {
  const cache = CacheService.getScriptCache();
  const attempts = Number(cache.get('admin_pin_fail_count') || 0);
  return attempts >= 8;
}

function recordPinAttempt_(success) {
  const cache = CacheService.getScriptCache();
  if (success) {
    cache.remove('admin_pin_fail_count');
  } else {
    const current = Number(cache.get('admin_pin_fail_count') || 0);
    cache.put('admin_pin_fail_count', String(current + 1), 300);
  }
}

/**
 * ฟังก์ชันช่วยเหลือสำหรับผู้ดูแลระบบ (รันใน Apps Script Editor ได้โดยตรง)
 * เพื่อตั้งค่าหรือรีเซ็ตรหัส Admin PIN ลงใน ScriptProperties
 */
function setAdminPin(newPin) {
  storeAdminPinHash_(newPin);
  logAudit_('SECURITY', 'SET_ADMIN_PIN', 'ADMIN_PIN', 'อัปเดตรหัส PIN ผ่าน Editor');
  console.log('✅ ตั้งค่ารหัส Admin PIN ใน ScriptProperties เรียบร้อยแล้ว');
}

/**
 * ฟังก์ชันช่วยเหลือสำหรับผู้ดูแลระบบ (รันใน Apps Script Editor ได้โดยตรง)
 * เพื่อตั้งค่า Telegram Bot Token และ Chat ID ลงใน ScriptProperties
 */
function setTelegramConfig(botToken, chatId) {
  const token = String(botToken || '').trim();
  const chat = String(chatId || '').trim();
  if (!token || !chat) {
    throw new Error('กรุณาระบุทั้ง botToken และ chatId ให้ครบถ้วน');
  }
  getScriptProps_().setProperties({
    [PROP_TELEGRAM_TOKEN]: token,
    [PROP_TELEGRAM_CHAT_ID]: chat
  });
  logAudit_('SECURITY', 'SET_TELEGRAM', 'TELEGRAM', 'อัปเดตค่าเชื่อมต่อ Telegram ผ่าน Editor');
  console.log('✅ บันทึก TELEGRAM_BOT_TOKEN และ TELEGRAM_CHAT_ID ลง ScriptProperties เรียบร้อยแล้ว');
}

/**
 * ตรวจสอบรหัส PIN ผู้บริหาร (รองรับการป้องกัน Brute-force และ SHA-256 Salt)
 */
function verifyAdminPin(pin) {
  if (isPinRateLimited_()) {
    return {
      valid: false,
      message: 'กรอกรหัสผิดเกินจำนวนครั้งที่กำหนด กรุณารอ 5 นาทีแล้วลองใหม่อีกครั้ง'
    };
  }

  if (!isAdminPinConfigured_()) {
    return {
      valid: false,
      message: 'ยังไม่ได้ตั้งค่ารหัส Admin PIN กรุณารัน setupSystem() หรือ setAdminPin("รหัส") ใน Apps Script Editor'
    };
  }

  const input = String(pin || '').trim();
  if (!input) {
    return { valid: false, message: 'กรุณากรอกรหัส PIN' };
  }

  const props = getScriptProps_();
  const salt = props.getProperty(PROP_ADMIN_PIN_SALT);
  const storedHash = props.getProperty(PROP_ADMIN_PIN_HASH);
  const computedHash = computePinHash_(input, salt);
  const valid = safeEquals_(computedHash, storedHash);

  recordPinAttempt_(valid);
  if (!valid) {
    return { valid: false, message: 'รหัส PIN ไม่ถูกต้อง' };
  }

  return { valid: true, message: 'ยืนยันตัวตนสำเร็จ' };
}

function assertAdminPin_(pin) {
  const result = verifyAdminPin(pin);
  if (!result.valid) {
    throw new Error('ไม่มีสิทธิ์เข้าถึง (PIN): ' + result.message);
  }
}

// =========================================================================
// ส่วนที่ 3: ติดตั้งระบบอัตโนมัติ (System Setup & Migration)
// =========================================================================

/**
 * รันฟังก์ชันนี้ 1 ครั้งเพื่อติดตั้ง/อัปเกรดแผ่นงานทั้ง 5 ชีต,
 * ย้ายค่าตั้งค่าสำคัญลง ScriptProperties และติดตั้ง Trigger รายงานรายวัน
 * (ไม่ลบหรือเขียนทับข้อมูลเดิมที่มีอยู่ในชีต)
 */
function setupSystem() {
  const props = getScriptProps_();
  if (!props.getProperty(PROP_SPREADSHEET_ID) && getSpreadsheetId_()) {
    props.setProperty(PROP_SPREADSHEET_ID, getSpreadsheetId_());
  }
  if (!props.getProperty(PROP_DRIVE_FOLDER_ID) && getDriveFolderId_()) {
    props.setProperty(PROP_DRIVE_FOLDER_ID, getDriveFolderId_());
  }

  const ss = getSpreadsheet_();

  // 1) data_check (เพิ่มคอลัมน์หัวตารางที่ขาดโดยไม่ทับข้อมูลเก่า)
  const dataSheet = ensureSheetWithHeaders_(ss, DATA_SHEET, DATA_CHECK_HEADERS);

  // 2) name
  ensureSheetWithHeaders_(ss, NAME_SHEET, NAME_HEADERS);

  // 3) position_checklists (สร้างและใส่ค่าตั้งต้นเฉพาะกรณีที่ยังไม่มีข้อมูล)
  const posChecklistSheet = ensureSheetWithHeaders_(ss, POSITION_CHECKLIST_SHEET, POSITION_CHECKLIST_HEADERS);
  if (posChecklistSheet.getLastRow() < 2 && DEFAULT_POSITION_CHECKLISTS.length > 0) {
    posChecklistSheet
      .getRange(2, 1, DEFAULT_POSITION_CHECKLISTS.length, POSITION_CHECKLIST_HEADERS.length)
      .setValues(DEFAULT_POSITION_CHECKLISTS);
  }

  // 4) audit_logs (หมายเหตุ: หากมีชีต leave_requests เดิมอยู่ ระบบจะคงข้อมูลเก่าไว้ไม่ลบ)
  ensureSheetWithHeaders_(ss, AUDIT_SHEET, AUDIT_HEADERS);

  // 5) data_list (คง B1 และ B2 เดิมไว้ และเพิ่มค่าที่ยังไม่มี)
  let configSheet = ss.getSheetByName(DATA_LIST_SHEET);
  if (!configSheet) {
    configSheet = ss.insertSheet(DATA_LIST_SHEET);
  }

  // ย้าย PIN เดิมจาก data_list!B3 ลง ScriptProperties หากยังไม่ได้ตั้ง PIN
  const legacyPin = String(configSheet.getRange('B3').getValue() || '').trim();
  if (!isAdminPinConfigured_()) {
    if (legacyPin && !legacyPin.includes('ScriptProperties')) {
      storeAdminPinHash_(legacyPin);
      configSheet.getRange('B3').setValue('(ย้ายไปเก็บใน ScriptProperties แล้ว)');
      console.log('✅ ย้าย Admin PIN เดิมจาก data_list!B3 ลง ScriptProperties เรียบร้อยแล้ว');
    } else {
      const generatedPin = String(Math.floor(100000 + Math.random() * 900000));
      storeAdminPinHash_(generatedPin);
      console.log('⚠️ สร้างรหัส Admin PIN เริ่มต้นชั่วคราว: ' + generatedPin + ' (กรุณาเปลี่ยนทันทีในหน้า Admin)');
    }
  }

  const defaults = [
    ['ระยะห่างสูงสุด (เมตร)', DEFAULT_MAX_DISTANCE],
    ['พิกัดเป้าหมาย (Lat, Lng)', '14.510033, 99.915932'],
    ['รหัส PIN ผู้บริหาร', '(เก็บใน ScriptProperties)'],
    ['หน้าที่ปฏิบัติงาน (คั่นด้วย ,)', DEFAULT_ROLES.join(', ')],
    ['ประเภทการลา/ไปราชการ (คั่นด้วย ,)', DEFAULT_LEAVE_TYPES.join(', ')],
    ['รายการเช็กลิสต์รถ/อุปกรณ์ (คั่นด้วย ,)', DEFAULT_CHECKLIST_ITEMS.join(', ')],
    ['เปิดนับมาสาย (true/false)', 'false'],
    ['ผ่อนผันมาสาย (นาที)', DEFAULT_GRACE_MINUTES],
    ['เวรกลางวัน (เริ่ม-สิ้นสุด)', DEFAULT_DAY_SHIFT_START + '-' + DEFAULT_DAY_SHIFT_END],
    ['เวรกลางคืน (เริ่ม-สิ้นสุด)', DEFAULT_NIGHT_SHIFT_START + '-' + DEFAULT_NIGHT_SHIFT_END],
    ['ชั่วโมงส่งรายงาน Telegram รายวัน (0-23)', DEFAULT_REPORT_HOUR]
  ];

  defaults.forEach((pair, idx) => {
    const row = idx + 1;
    const curLabel = String(configSheet.getRange(row, 1).getValue() || '').trim();
    const curVal = configSheet.getRange(row, 2).getValue();
    if (!curLabel) {
      configSheet.getRange(row, 1).setValue(pair[0]).setFontWeight('bold');
    }
    if (curVal === '' || curVal === null || typeof curVal === 'undefined') {
      configSheet.getRange(row, 2).setValue(pair[1]);
    }
  });
  configSheet.getRange('A1:A11').setFontWeight('bold');

  // 6) ติดตั้ง Trigger ส่งสรุป Telegram รายวัน
  const reportHour = getConfigInternal_().reportHour;
  installDailyReportTriggerInternal_(reportHour);

  const tg = getTelegramCredentials_();
  if (!tg.token || !tg.chatId) {
    console.warn('⚠️ ยังไม่ได้ตั้งค่า TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID กรุณาตั้งค่าผ่านหน้า Admin หรือรัน setTelegramConfig("TOKEN", "CHAT_ID")');
  }

  logAudit_('SYSTEM', 'SETUP_SYSTEM', 'ALL_SHEETS', 'ติดตั้ง/อัปเกรดโครงสร้าง 5 แผ่นงาน (data_check rows=' + dataSheet.getLastRow() + ')');
  console.log('✅ ติดตั้งระบบครบทั้ง 5 เฟสเรียบร้อยแล้ว');
}

function ensureSheetWithHeaders_(ss, sheetName, headers) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    // อัปเกรดเฉพาะคอลัมน์หัวตารางที่ยังไม่เคยมี (ไม่ทับข้อมูลเดิม)
    const existingCols = sheet.getLastColumn();
    if (existingCols < headers.length) {
      const missingHeaders = headers.slice(existingCols);
      sheet.getRange(1, existingCols + 1, 1, missingHeaders.length).setValues([missingHeaders]);
    }
  }
  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setBackground('#e2e8f0');
  sheet.setFrozenRows(1);
  return sheet;
}

function installDailyReportTriggerInternal_(hour) {
  const parsed = parseInt(hour, 10);
  const safeHour = Math.max(0, Math.min(23, isNaN(parsed) ? DEFAULT_REPORT_HOUR : parsed));
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'sendDailyReport') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('sendDailyReport')
    .timeBased()
    .everyDays(1)
    .atHour(safeHour)
    .create();
  return safeHour;
}

// =========================================================================
// ส่วนที่ 4: จุดเริ่มต้น Web App Routing & JSON API
// =========================================================================

/**
 * รองรับ:
 * - หน้าเว็บ: ?page=form (ค่าเริ่มต้น) | ?page=dashboard | ?page=report | ?page=admin
 * - JSON API (GET): ?action=getNames | getConfigValues | getTodayLogs | getEmployeeStatus&name=... | getDashboardSummary&date=...&pin=...
 */
function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};

  if (params.action) {
    try {
      const action = String(params.action).trim();
      let data;
      if (action === 'getNames') {
        data = getNames();
      } else if (action === 'getConfigValues') {
        data = getConfigValues();
      } else if (action === 'getTodayLogs') {
        data = getTodayLogs();
      } else if (action === 'getEmployeeStatus') {
        data = getEmployeeStatus(params.name || '');
      } else if (action === 'getDashboardSummary') {
        data = getDashboardSummary(params.date || '', params.pin || '');
      } else {
        return createJsonResponse({ ok: false, error: 'ไม่รองรับคำสั่ง GET: ' + action });
      }
      return createJsonResponse({ ok: true, data: data });
    } catch (error) {
      return createJsonResponse({ ok: false, error: error.message || 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
    }
  }

  const page = String(params.page || 'form').toLowerCase().trim();
  const webAppUrl = getWebAppUrl_();
  let templateName = 'form';
  let initialPage = 'form';
  let pageTitle = 'ระบบลงเวลาปฏิบัติงานออนไลน์ - หน่วยกู้ชีพ อบต.พลับพลาไชย';

  if (page === 'dashboard') {
    templateName = 'form';
    initialPage = 'dashboard';
    pageTitle = 'Dashboard ผู้บริหาร - หน่วยกู้ชีพ อบต.พลับพลาไชย';
  } else if (page === 'history') {
    templateName = 'form';
    initialPage = 'history';
    pageTitle = 'ประวัติรายการวันนี้ - หน่วยกู้ชีพ อบต.พลับพลาไชย';
  } else if (page === 'report') {
    templateName = 'report';
    initialPage = 'report';
    pageTitle = 'รายงานสรุปการปฏิบัติงานประจำเดือน - หน่วยกู้ชีพ อบต.พลับพลาไชย';
  } else if (page === 'admin') {
    templateName = 'admin';
    initialPage = 'admin';
    pageTitle = 'ผู้ดูแลระบบและบำรุงรักษา - หน่วยกู้ชีพ อบต.พลับพลาไชย';
  }

  const template = HtmlService.createTemplateFromFile(templateName);
  template.initialPage = initialPage;
  template.webAppUrl = webAppUrl;

  return template.evaluate()
    .setTitle(pageTitle)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * JSON API แบบ POST สำหรับเรียกจากภายนอก
 * หมายเหตุ: ไม่เปิด uploadImage แบบสาธารณะโดยไม่ผูกกับ saveData/submitLeaveRequest เพื่อลดความเสี่ยง Drive เต็ม
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({ ok: false, error: 'ไม่พบข้อมูลคำขอ (POST Body ว่างเปล่า)' });
    }

    let body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return createJsonResponse({ ok: false, error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' });
    }

    const action = body && body.action ? String(body.action).trim() : '';
    const payload = body ? body.payload : undefined;
    const pin = body && body.pin ? String(body.pin) : '';
    let data;

    if (action === 'getNames') {
      data = getNames();
    } else if (action === 'getConfigValues') {
      data = getConfigValues();
    } else if (action === 'getEmployeeStatus') {
      data = getEmployeeStatus(payload);
    } else if (action === 'getTodayLogs') {
      data = getTodayLogs();
    } else if (action === 'saveData') {
      data = saveData(payload);
    } else if (action === 'submitLeaveRequest') {
      data = submitLeaveRequest(payload);
    } else if (action === 'verifyAdminPin') {
      data = verifyAdminPin(pin || payload);
    } else if (action === 'getDashboardSummary') {
      const dateStr = (payload && typeof payload === 'object') ? payload.dateStr : payload;
      const reqPin = pin || (payload && payload.pin);
      data = getDashboardSummary(dateStr, reqPin);
    } else if (action === 'getMonthlySummary') {
      const ym = (payload && typeof payload === 'object') ? payload.yearMonth : payload;
      const reqPin = pin || (payload && payload.pin);
      data = getMonthlySummary(ym, reqPin);
    } else if (action === 'getMonthlyCalendarData') {
      const ym = (payload && typeof payload === 'object') ? payload.yearMonth : payload;
      const reqPin = pin || (payload && payload.pin);
      data = getMonthlyCalendarData(ym, reqPin);
    } else {
      return createJsonResponse({ ok: false, error: 'ไม่รองรับคำสั่ง POST: ' + action });
    }

    return createJsonResponse({ ok: true, data: data });
  } catch (error) {
    console.error('Error in doPost:', error);
    return createJsonResponse({ ok: false, error: error.message || 'ไม่สามารถดำเนินการได้' });
  }
}

function getWebAppUrl_() {
  try {
    return ScriptApp.getService().getUrl() || '';
  } catch (ignore) {
    return '';
  }
}

function createJsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function include(filename, templateVars) {
  const tpl = HtmlService.createTemplateFromFile(filename);
  tpl.webAppUrl = getWebAppUrl_();
  if (templateVars && typeof templateVars === 'object') {
    Object.keys(templateVars).forEach(k => {
      tpl[k] = templateVars[k];
    });
  }
  return tpl.evaluate().getContent();
}

// =========================================================================
// ส่วนที่ 5: เฟส 1 & 3 — รายชื่อ พิกัด กะ 12 ชม. เช็กลิสต์ และการลงเวลา
// =========================================================================

function getStaffRecordsInternal_() {
  const sheet = getSpreadsheet_().getSheetByName(NAME_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const lastCol = Math.max(4, sheet.getLastColumn());
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastCol).getValues();
  const list = [];

  rows.forEach((row, i) => {
    const name = String(row[0] || '').trim();
    if (!name) return;
    const statusRaw = String(row[3] || '').trim();
    const isActive = statusRaw !== 'พักงาน' && statusRaw !== 'ปิดใช้งาน' && statusRaw.toLowerCase() !== 'inactive';
    list.push({
      rowIndex: i + 2,
      name: name,
      position: String(row[1] || '').trim(),
      defaultRole: String(row[2] || '').trim(),
      status: isActive ? 'ใช้งาน' : 'พักงาน',
      isActive: isActive
    });
  });

  return list;
}

/**
 * ดึงรายชื่อเจ้าหน้าที่ที่เปิดใช้งานทั้งหมด (ตัดชื่อซ้ำอัตโนมัติ)
 */
function getNames() {
  try {
    const records = getStaffRecordsInternal_();
    const uniqueNames = [];
    records.forEach(r => {
      if (r.isActive && uniqueNames.indexOf(r.name) === -1) {
        uniqueNames.push(r.name);
      }
    });
    return uniqueNames;
  } catch (error) {
    console.error('Error in getNames:', error);
    throw new Error('ไม่สามารถดึงรายชื่อเจ้าหน้าที่ได้: ' + error.message);
  }
}

function parseCommaList_(rawValue, fallbackArray) {
  const raw = String(rawValue || '').trim();
  if (!raw) return fallbackArray.slice();
  const items = raw
    .split(/[,;\n]/)
    .map(s => s.trim())
    .filter(Boolean);
  const unique = [];
  items.forEach(item => {
    if (unique.indexOf(item) === -1) unique.push(item);
  });
  return unique.length > 0 ? unique : fallbackArray.slice();
}

function parseShiftRange_(rawValue, fallbackStart, fallbackEnd) {
  const raw = String(rawValue || '').trim();
  const m = raw.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  if (m) {
    return {
      start: normalizeHHMM_(m[1], fallbackStart),
      end: normalizeHHMM_(m[2], fallbackEnd)
    };
  }
  return { start: fallbackStart, end: fallbackEnd };
}

function normalizeHHMM_(str, fallback) {
  const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

function hhmmToMinutes_(hhmm) {
  const parts = String(hhmm || '').split(':');
  return (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
}

function buildShiftLabel_(prefix, range) {
  return `${prefix} (${range.start}–${range.end})`;
}

function getConfigInternal_() {
  const sheet = getSpreadsheet_().getSheetByName(DATA_LIST_SHEET);
  let maxDistance = DEFAULT_MAX_DISTANCE;
  let targetLatitude = NaN;
  let targetLongitude = NaN;
  let isConfigured = false;
  let roles = DEFAULT_ROLES.slice();
  let leaveTypes = DEFAULT_LEAVE_TYPES.slice();
  let checklistItems = DEFAULT_CHECKLIST_ITEMS.slice();
  let lateTrackingEnabled = false;
  let lateGraceMinutes = DEFAULT_GRACE_MINUTES;
  let dayRange = { start: DEFAULT_DAY_SHIFT_START, end: DEFAULT_DAY_SHIFT_END };
  let nightRange = { start: DEFAULT_NIGHT_SHIFT_START, end: DEFAULT_NIGHT_SHIFT_END };
  let reportHour = DEFAULT_REPORT_HOUR;

  if (sheet && sheet.getLastRow() >= 1) {
    const vals = sheet.getRange(1, 1, Math.max(11, sheet.getLastRow()), 2).getValues();

    const distVal = Number(vals[0] ? vals[0][1] : NaN);
    if (!isNaN(distVal) && distVal > 0) maxDistance = distVal;

    const rawCoord = String(vals[1] ? vals[1][1] : '').trim();
    const parts = rawCoord.split(',');
    if (parts.length >= 2) {
      const pLat = parseFloat(parts[0].trim());
      const pLng = parseFloat(parts[1].trim());
      if (!isNaN(pLat) && !isNaN(pLng) && Math.abs(pLat) <= 90 && Math.abs(pLng) <= 180) {
        targetLatitude = pLat;
        targetLongitude = pLng;
        isConfigured = true;
      }
    }

    if (vals[3] && String(vals[3][1] || '').trim()) {
      roles = parseCommaList_(vals[3][1], DEFAULT_ROLES);
    }
    if (vals[4] && String(vals[4][1] || '').trim()) {
      leaveTypes = parseCommaList_(vals[4][1], DEFAULT_LEAVE_TYPES);
    }
    if (vals[5] && String(vals[5][1] || '').trim()) {
      checklistItems = parseCommaList_(vals[5][1], DEFAULT_CHECKLIST_ITEMS);
    }
    if (vals[6]) {
      const rawFlag = String(vals[6][1] || '').trim().toLowerCase();
      lateTrackingEnabled = (rawFlag === 'true' || rawFlag === '1' || rawFlag === 'yes' || rawFlag === 'เปิด');
    }
    if (vals[7]) {
      const g = Number(vals[7][1]);
      if (!isNaN(g) && g >= 0 && g <= 180) lateGraceMinutes = Math.round(g);
    }
    if (vals[8] && String(vals[8][1] || '').trim()) {
      dayRange = parseShiftRange_(vals[8][1], DEFAULT_DAY_SHIFT_START, DEFAULT_DAY_SHIFT_END);
    }
    if (vals[9] && String(vals[9][1] || '').trim()) {
      nightRange = parseShiftRange_(vals[9][1], DEFAULT_NIGHT_SHIFT_START, DEFAULT_NIGHT_SHIFT_END);
    }
    if (vals[10]) {
      const hr = parseInt(vals[10][1], 10);
      if (!isNaN(hr) && hr >= 0 && hr <= 23) reportHour = hr;
    }
  }

  const dayLabel = buildShiftLabel_('เวรกลางวัน', dayRange);
  const nightLabel = buildShiftLabel_('เวรกลางคืน', nightRange);
  const tg = getTelegramCredentials_();

  return {
    maxDistance: maxDistance,
    targetLatitude: isConfigured ? targetLatitude : 0,
    targetLongitude: isConfigured ? targetLongitude : 0,
    isConfigured: isConfigured,
    roles: roles,
    leaveTypes: leaveTypes,
    checklistItems: checklistItems,
    lateTrackingEnabled: lateTrackingEnabled,
    lateGraceMinutes: lateGraceMinutes,
    shifts: [
      { key: 'DAY', label: dayLabel, start: dayRange.start, end: dayRange.end },
      { key: 'NIGHT', label: nightLabel, start: nightRange.start, end: nightRange.end }
    ],
    dayShiftLabel: dayLabel,
    nightShiftLabel: nightLabel,
    reportHour: reportHour,
    pinRequired: true,
    pinConfigured: isAdminPinConfigured_(),
    hasTelegramConfigured: Boolean(tg.token && tg.chatId)
  };
}

function readPositionChecklistsInternal_() {
  const sheet = getSpreadsheet_().getSheetByName(POSITION_CHECKLIST_SHEET);
  if (!sheet || sheet.getLastRow() < 2) {
    return DEFAULT_POSITION_CHECKLISTS.map((row, idx) => ({
      rowIndex: idx + 2,
      position: String(row[0] || '').trim(),
      item: String(row[1] || '').trim(),
      status: String(row[2] || 'ใช้งาน').trim(),
      isActive: true,
      isDefaultFallback: true
    }));
  }

  const lastCol = Math.max(3, sheet.getLastColumn());
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastCol).getValues();
  const list = [];
  values.forEach((row, idx) => {
    const position = String(row[0] || '').trim();
    const item = String(row[1] || '').trim();
    if (!position || !item) return;
    const statusRaw = String(row[2] || '').trim();
    const isActive = statusRaw !== 'พักงาน' && statusRaw !== 'ปิดใช้งาน' && statusRaw.toLowerCase() !== 'inactive';
    list.push({
      rowIndex: idx + 2,
      position: position,
      item: item,
      status: isActive ? 'ใช้งาน' : 'พักงาน',
      isActive: isActive,
      isDefaultFallback: false
    });
  });
  return list;
}

function getPositionChecklistsMapInternal_(cfg) {
  const rows = readPositionChecklistsInternal_();
  const map = {};
  const positionOrder = [];

  rows.forEach(r => {
    if (!r.isActive) return;
    if (!map[r.position]) {
      map[r.position] = [];
      if (r.position !== 'ทั่วไป') positionOrder.push(r.position);
    }
    if (map[r.position].indexOf(r.item) === -1) {
      map[r.position].push(r.item);
    }
  });

  // รวมตำแหน่งจาก data_list และชีต name เพื่อให้ตัวเลือก Dropdown ตำแหน่งครบถ้วน
  const addPos = (p) => {
    const clean = String(p || '').trim();
    if (clean && clean !== 'ทั่วไป' && positionOrder.indexOf(clean) === -1) {
      positionOrder.push(clean);
    }
  };
  ((cfg && cfg.roles) || []).forEach(addPos);
  getStaffRecordsInternal_().forEach(s => {
    if (!s.isActive) return;
    if (s.position) addPos(s.position);
    else if (s.defaultRole) addPos(s.defaultRole);
  });

  const fallback = (map['ทั่วไป'] && map['ทั่วไป'].length > 0)
    ? map['ทั่วไป'].slice()
    : ((cfg && cfg.checklistItems && cfg.checklistItems.length > 0) ? cfg.checklistItems.slice() : DEFAULT_CHECKLIST_ITEMS.slice());

  return {
    map: map,
    positions: positionOrder,
    fallback: fallback
  };
}

function resolveStaffPosition_(staffRec, checklistsMap) {
  if (!staffRec) return '';
  const pos = String(staffRec.position || '').trim();
  const role = String(staffRec.defaultRole || '').trim();
  if (pos && checklistsMap && checklistsMap[pos] && checklistsMap[pos].length > 0) return pos;
  if (role && checklistsMap && checklistsMap[role] && checklistsMap[role].length > 0) return role;
  return pos || role || '';
}

/**
 * ส่งค่าตั้งค่าสาธารณะสำหรับหน้าฟอร์มลงเวลา (ไม่มี Secrets หลุดออกไป)
 */
function getConfigValues() {
  try {
    const cfg = getConfigInternal_();
    const posBundle = getPositionChecklistsMapInternal_(cfg);
    const staffDirectory = getStaffRecordsInternal_()
      .filter(s => s.isActive)
      .map(s => ({
        name: s.name,
        position: resolveStaffPosition_(s, posBundle.map),
        rawPosition: s.position,
        defaultRole: s.defaultRole
      }));

    return {
      maxDistance: cfg.maxDistance,
      targetLatitude: cfg.targetLatitude,
      targetLongitude: cfg.targetLongitude,
      isConfigured: cfg.isConfigured,
      positions: posBundle.positions,
      roles: posBundle.positions,
      staffDirectory: staffDirectory,
      checklistsByPosition: posBundle.map,
      defaultChecklistItems: posBundle.fallback,
      checklistItems: posBundle.fallback,
      shifts: cfg.shifts,
      lateTrackingEnabled: cfg.lateTrackingEnabled,
      lateGraceMinutes: cfg.lateGraceMinutes,
      pinRequired: true,
      pinConfigured: cfg.pinConfigured,
      hasTelegramConfigured: cfg.hasTelegramConfigured
    };
  } catch (error) {
    console.error('Error in getConfigValues:', error);
    throw new Error('ไม่สามารถดึงค่าตั้งค่าระบบได้: ' + error.message);
  }
}

/**
 * คำนวณกะ/เวร 12 ชั่วโมงจากเวลา (07:01–19:00 = กลางวัน, นอกเหนือจากนั้น = กลางคืน 19:01–06:59)
 */
function detectShiftFromDate_(dateObj, cfg) {
  const hhmm = Utilities.formatDate(dateObj, TIMEZONE, 'HH:mm');
  const mins = hhmmToMinutes_(hhmm);
  const dayStart = hhmmToMinutes_(cfg.shifts[0].start);
  const dayEnd = hhmmToMinutes_(cfg.shifts[0].end);

  if (dayStart <= dayEnd) {
    if (mins >= dayStart && mins <= dayEnd) {
      return cfg.shifts[0].label;
    }
    return cfg.shifts[1].label;
  }
  if (mins >= dayStart || mins <= dayEnd) {
    return cfg.shifts[0].label;
  }
  return cfg.shifts[1].label;
}

function isDayShiftLabel_(shiftLabel, cfg) {
  const s = String(shiftLabel || '');
  if (!s) return true;
  if (s === cfg.dayShiftLabel || s.includes('กลางวัน')) return true;
  if (s === cfg.nightShiftLabel || s.includes('กลางคืน')) return false;
  return true;
}

/**
 * คำนวณนาทีที่มาสาย (เฉพาะกรณีเปิด enableLateTracking = true)
 */
function computeLateMinutes_(checkInDate, shiftLabel, cfg) {
  if (!cfg.lateTrackingEnabled) return 0;

  const hhmm = Utilities.formatDate(checkInDate, TIMEZONE, 'HH:mm');
  const curMins = hhmmToMinutes_(hhmm);
  const isDay = isDayShiftLabel_(shiftLabel, cfg);
  const expectedStartStr = isDay ? cfg.shifts[0].start : cfg.shifts[1].start;
  const expectedStartMins = hhmmToMinutes_(expectedStartStr);
  const grace = Number(cfg.lateGraceMinutes) || 0;

  if (isDay) {
    const diff = curMins - expectedStartMins;
    return diff > grace ? diff : 0;
  }

  // เวรกลางคืน (19:01–06:59): ไม่คิดสายหากลงเวลาระหว่าง 00:00–06:59 หรือก่อนเวลาเริ่มกะ
  if (curMins < 12 * 60) {
    return 0;
  }
  const diff = curMins - expectedStartMins;
  return diff > grace ? diff : 0;
}

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = deg => deg * (Math.PI / 180);
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function parseSheetDate_(val) {
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val;
  }
  const raw = String(val || '').trim();
  if (!raw) return null;

  // รองรับรูปแบบ dd/MM/yyyy HH:mm:ss หรือ yyyy-MM-dd HH:mm:ss
  const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmy) {
    let year = parseInt(dmy[3], 10);
    if (year > 2400) year -= 543;
    const month = parseInt(dmy[2], 10) - 1;
    const day = parseInt(dmy[1], 10);
    const hh = parseInt(dmy[4] || '0', 10);
    const mm = parseInt(dmy[5] || '0', 10);
    const ss = parseInt(dmy[6] || '0', 10);
    const d = new Date(year, month, day, hh, mm, ss);
    return isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function readAllAttendanceRows_() {
  const sheet = getSpreadsheet_().getSheetByName(DATA_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const lastCol = Math.max(DATA_CHECK_HEADERS.length, sheet.getLastColumn());
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastCol).getValues();
  const rows = [];

  values.forEach((row, idx) => {
    const dt = parseSheetDate_(row[0]);
    const name = String(row[1] || '').trim();
    const type = String(row[2] || '').trim();
    if (!dt || !name || !type) return;

    rows.push({
      rowIndex: idx + 2,
      time: dt,
      dateStr: Utilities.formatDate(dt, TIMEZONE, 'yyyy-MM-dd'),
      timeStr: Utilities.formatDate(dt, TIMEZONE, 'HH:mm:ss'),
      name: name,
      type: type,
      lat: row[3] !== '' && !isNaN(Number(row[3])) ? Number(row[3]) : null,
      lng: row[4] !== '' && !isNaN(Number(row[4])) ? Number(row[4]) : null,
      statusText: String(row[5] || '').trim(),
      imageUrl: sanitizeHttpUrl_(row[6]),
      workTime: String(row[7] || '').trim(),
      role: String(row[8] || '').trim(),
      distance: row[9] !== '' && !isNaN(Number(row[9])) ? Number(row[9]) : null,
      shift: String(row[10] || '').trim(),
      checklist: String(row[11] || '').trim(),
      note: String(row[12] || '').trim(),
      lateMinutes: row[13] !== '' && !isNaN(Number(row[13])) ? Number(row[13]) : 0,
      editedBy: String(row[14] || '').trim()
    });
  });

  rows.sort((a, b) => a.time - b.time);
  return rows;
}

function readAllLeaveRows_() {
  const sheet = getSpreadsheet_().getSheetByName(LEAVE_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const lastCol = Math.max(LEAVE_HEADERS.length, sheet.getLastColumn());
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastCol).getValues();
  const rows = [];

  values.forEach((row, idx) => {
    const name = String(row[1] || '').trim();
    const leaveType = String(row[2] || '').trim();
    const startDate = normalizeDateCellToIso_(row[3]);
    const endDate = normalizeDateCellToIso_(row[4]);
    if (!name || !startDate) return;

    const createdAt = parseSheetDate_(row[0]);
    const effectiveEnd = endDate && endDate >= startDate ? endDate : startDate;
    const daysRaw = Number(row[5]);
    const dayCount = (!isNaN(daysRaw) && daysRaw > 0) ? daysRaw : countInclusiveDays_(startDate, effectiveEnd);
    const status = String(row[8] || 'รออนุมัติ').trim() || 'รออนุมัติ';

    rows.push({
      rowIndex: idx + 2,
      createdAt: createdAt,
      createdStr: createdAt ? Utilities.formatDate(createdAt, TIMEZONE, 'yyyy-MM-dd HH:mm') : '-',
      name: name,
      leaveType: leaveType,
      startDate: startDate,
      endDate: effectiveEnd,
      days: dayCount,
      reason: String(row[6] || '').trim(),
      docUrl: sanitizeHttpUrl_(row[7]),
      status: status,
      adminNote: String(row[9] || '').trim()
    });
  });

  return rows;
}

function normalizeDateCellToIso_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
  }
  const raw = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const d = parseSheetDate_(raw);
  return d ? Utilities.formatDate(d, TIMEZONE, 'yyyy-MM-dd') : '';
}

function countInclusiveDays_(startIso, endIso) {
  const s = new Date(startIso + 'T00:00:00Z');
  const e = new Date(endIso + 'T00:00:00Z');
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 1;
  return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
}

function sanitizeHttpUrl_(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return '';
}

/**
 * ตรวจสอบสถานะเวรล่าสุดของเจ้าหน้าที่ (ใช้เติมข้อมูลอัตโนมัติในหน้าฟอร์ม)
 */
function getEmployeeStatus(name) {
  const target = String(name || '').trim();
  if (!target) {
    return { status: 'READY', message: 'กรุณาเลือกชื่อเจ้าหน้าที่' };
  }

  const cfg = getConfigInternal_();
  const rows = readAllAttendanceRows_().filter(r => r.name === target);
  if (rows.length === 0) {
    return {
      status: 'READY',
      message: 'พร้อมลงเวลาเข้างาน (ยังไม่พบประวัติการเข้าเวรล่าสุด)',
      activeRole: getDefaultRoleForStaff_(target),
      activeShift: detectShiftFromDate_(new Date(), cfg)
    };
  }

  const latest = rows[rows.length - 1];
  const hoursDiff = (new Date() - latest.time) / (1000 * 60 * 60);

  if (latest.type === 'เข้างาน') {
    if (hoursDiff <= 24) {
      return {
        status: 'CHECKED_IN',
        message: `เข้างานไว้เมื่อ ${formatThaiDateShort_(latest.time)} เวลา ${latest.timeStr.slice(0, 5)} น. (${hoursDiff.toFixed(1)} ชม.ที่แล้ว)`,
        checkInTime: latest.timeStr,
        hoursElapsed: Number(hoursDiff.toFixed(1)),
        activeRole: latest.role || getDefaultRoleForStaff_(target),
        activeShift: latest.shift || detectShiftFromDate_(latest.time, cfg)
      };
    }
    return {
      status: 'EXPIRED_CHECK_IN',
      message: `พบรายการเข้างานค้างเกิน 24 ชม. (${formatThaiDateShort_(latest.time)} ${latest.timeStr.slice(0, 5)} น.) กรุณาแจ้งแอดมินปิดเวรหรือลงเวลาเข้างานใหม่`,
      activeRole: getDefaultRoleForStaff_(target),
      activeShift: detectShiftFromDate_(new Date(), cfg)
    };
  }

  return {
    status: 'READY',
    message: `ลงเวลาออกล่าสุดเมื่อ ${formatThaiDateShort_(latest.time)} เวลา ${latest.timeStr.slice(0, 5)} น. พร้อมเข้างานรอบใหม่`,
    activeRole: getDefaultRoleForStaff_(target),
    activeShift: detectShiftFromDate_(new Date(), cfg)
  };
}

function getDefaultRoleForStaff_(name) {
  const staff = getStaffRecordsInternal_().find(s => s.name === name);
  if (!staff) return '';
  const posBundle = getPositionChecklistsMapInternal_(getConfigInternal_());
  return resolveStaffPosition_(staff, posBundle.map);
}

function calculateWorkTime_(checkInTime, checkOutTime) {
  const diffMs = Math.max(0, checkOutTime - checkInTime);
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);
  return {
    diffMs: diffMs,
    hours: hours,
    minutes: minutes,
    seconds: seconds,
    display: `${hours} ชั่วโมง ${minutes} นาที ${seconds} วินาที`
  };
}

function parseWorkTimeMs_(workTimeStr, fallbackIn, fallbackOut) {
  if (fallbackIn instanceof Date && fallbackOut instanceof Date && !isNaN(fallbackIn) && !isNaN(fallbackOut)) {
    return Math.max(0, fallbackOut - fallbackIn);
  }
  const str = String(workTimeStr || '');
  const h = Number((str.match(/(\d+)\s*ชั่วโมง/) || [])[1] || 0);
  const m = Number((str.match(/(\d+)\s*นาที/) || [])[1] || 0);
  const s = Number((str.match(/(\d+)\s*วินาที/) || [])[1] || 0);
  return ((h * 3600) + (m * 60) + s) * 1000;
}

function formatMsAsThaiDuration_(ms) {
  const totalSecs = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  return `${h} ชม. ${m} นาที`;
}

function formatMsAsHHMM_(ms) {
  const totalMins = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function createImageBlobFromBase64_(base64Image, prefix) {
  if (!base64Image) throw new Error('ไม่พบข้อมูลรูปภาพ');
  const raw = String(base64Image);
  const cleanBase64 = raw.indexOf(',') !== -1 ? raw.split(',')[1] : raw;
  if (cleanBase64.length > 6 * 1024 * 1024) {
    throw new Error('ขนาดไฟล์ภาพใหญ่เกินไป (จำกัดไม่เกิน ~4.5 MB)');
  }
  const decoded = Utilities.base64Decode(cleanBase64);
  const safePrefix = String(prefix || 'attendance').replace(/[^a-zA-Z0-9_-]/g, '');
  return Utilities.newBlob(decoded, MimeType.JPEG, `${safePrefix}_${Date.now()}.jpg`);
}

function saveBlobToDrive_(blob) {
  const folder = DriveApp.getFolderById(getDriveFolderId_());
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return `https://drive.google.com/thumbnail?id=${file.getId()}&sz=w1000`;
}

/**
 * ฟังก์ชันหลักสำหรับบันทึกเวลาเข้า-ออกงาน
 * - รองรับทั้ง imageBase64 และ base64Image
 * - บันทึกหน้าที่, ระยะห่าง, กะ 12 ชม., เช็กลิสต์รถ/อุปกรณ์ และหมายเหตุ
 * - ไม่ยอมรับ URL ภายนอกโดยตรงจาก Client เพื่อป้องกันช่องโหว่ URL Injection
 */
function saveData(data) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, DATA_SHEET, DATA_CHECK_HEADERS);
    const cfg = getConfigInternal_();

    const name = data && data.name ? String(data.name).trim() : '';
    const checkType = data && data.checkType ? String(data.checkType).trim() : '';
    const role = data && (data.position || data.role) ? String(data.position || data.role).trim() : '';
    const lat = Number(data ? data.latitude : NaN);
    const lng = Number(data ? data.longitude : NaN);
    const rawImage = data ? (data.imageBase64 || data.base64Image || '') : '';
    const checklistArr = Array.isArray(data && data.checklist)
      ? data.checklist.map(s => String(s || '').trim()).filter(Boolean)
      : (data && data.checklist ? [String(data.checklist).trim()].filter(Boolean) : []);
    const checklistStr = checklistArr.join(', ');
    const note = data && data.note ? String(data.note).trim().slice(0, 500) : '';

    if (!name || !checkType || isNaN(lat) || isNaN(lng)) {
      throw new Error('กรุณากรอกข้อมูลและดึงพิกัด GPS ให้ครบถ้วน');
    }
    if (!cfg.isConfigured) {
      throw new Error('ยังไม่ได้ตั้งค่าพิกัดพื้นที่ปฏิบัติงานในชีต data_list ช่อง B2');
    }

    const validNames = getNames();
    if (validNames.length > 0 && validNames.indexOf(name) === -1) {
      throw new Error('ไม่พบรายชื่อนี้ในทะเบียนเจ้าหน้าที่ที่เปิดใช้งาน กรุณาเลือกจากรายการ');
    }

    const distance = calculateDistanceMeters(lat, lng, cfg.targetLatitude, cfg.targetLongitude);
    if (distance > cfg.maxDistance) {
      throw new Error(`คุณอยู่นอกเขตพื้นที่ที่อนุญาต (ห่างจากจุดเป้าหมาย ${distance.toFixed(1)} เมตร / กำหนดไม่เกิน ${cfg.maxDistance} เมตร)`);
    }

    const now = new Date();
    const allUserRows = readAllAttendanceRows_().filter(r => r.name === name);
    const latest = allUserRows.length > 0 ? allUserRows[allUserRows.length - 1] : null;

    let shiftLabel = data && data.shift ? String(data.shift).trim() : '';
    const validShiftLabels = cfg.shifts.map(s => s.label);
    if (validShiftLabels.indexOf(shiftLabel) === -1) {
      shiftLabel = detectShiftFromDate_(now, cfg);
    }

    let checkInTimeStr = '';
    let workTimeDisplay = '';
    let lateMinutes = 0;

    if (checkType === 'เข้างาน') {
      if (latest && latest.type === 'เข้างาน') {
        const hoursDiff = (now - latest.time) / (1000 * 60 * 60);
        if (hoursDiff <= 24) {
          throw new Error(`คุณได้ลงเวลาเข้างานไปแล้วเมื่อ ${latest.timeStr} น. กรุณาลงเวลาออกงานก่อนเข้างานรอบใหม่`);
        }
      }
      lateMinutes = computeLateMinutes_(now, shiftLabel, cfg);
    } else if (checkType === 'ออกงาน') {
      if (!latest) {
        throw new Error('คุณยังไม่ได้ลงชื่อเข้างานในระบบ');
      }
      if (latest.type === 'ออกงาน') {
        throw new Error('คุณได้ลงเวลาออกงานรอบล่าสุดไปแล้ว กรุณาลงเวลาเข้างานก่อน');
      }
      const hoursDiff = (now - latest.time) / (1000 * 60 * 60);
      if (hoursDiff > 24) {
        throw new Error('รายการเข้างานล่าสุดเกิน 24 ชม. แล้ว กรุณาแจ้งแอดมินปิดเวรเก่า หรือลงเวลาเข้างานใหม่');
      }
      checkInTimeStr = latest.timeStr;
      shiftLabel = latest.shift || shiftLabel;
      const wt = calculateWorkTime_(latest.time, now);
      workTimeDisplay = wt.display;
    } else {
      throw new Error('ประเภทการลงเวลาไม่ถูกต้อง');
    }

    if (!rawImage) {
      throw new Error('กรุณาถ่ายภาพยืนยันตัวตนก่อนบันทึก');
    }

    const photoBlob = createImageBlobFromBase64_(rawImage, checkType === 'เข้างาน' ? 'in' : 'out');
    const finalImageUrl = saveBlobToDrive_(photoBlob);

    const statusMsg = checkType === 'เข้างาน' ? 'บันทึกเข้างานเรียบร้อย' : 'บันทึกออกงานเรียบร้อย';
    const timeString = Utilities.formatDate(now, TIMEZONE, 'HH:mm:ss');
    const thaiDateStr = formatThaiDate_(now);

    const rowData = [
      now,
      name,
      checkType,
      lat,
      lng,
      statusMsg,
      finalImageUrl,
      workTimeDisplay,
      role || getDefaultRoleForStaff_(name) || '-',
      Number(distance.toFixed(1)),
      shiftLabel,
      checklistStr,
      note,
      lateMinutes,
      ''
    ];

    sheet.getRange(sheet.getLastRow() + 1, 1, 1, rowData.length).setValues([rowData]);

    // แจ้งเตือน Telegram (หากขัดข้องไม่ให้กระทบการบันทึก)
    try {
      sendTelegramNotification_(
        name,
        checkType,
        timeString,
        lat,
        lng,
        finalImageUrl,
        workTimeDisplay,
        photoBlob,
        {
          role: rowData[8],
          shift: shiftLabel,
          distance: distance.toFixed(1),
          checklist: checklistStr,
          note: note,
          lateMinutes: lateMinutes
        }
      );
    } catch (tgErr) {
      console.error('Telegram notify error:', tgErr);
    }

    return {
      message: statusMsg,
      timestamp: timeString,
      dateStr: thaiDateStr,
      role: rowData[8],
      shift: shiftLabel,
      checkInTime: checkInTimeStr,
      workTime: workTimeDisplay,
      distance: Number(distance.toFixed(1)),
      checklist: checklistStr,
      note: note,
      lateMinutes: lateMinutes
    };
  } catch (error) {
    console.error('Error in saveData:', error);
    throw new Error(error.message || 'ไม่สามารถบันทึกข้อมูลได้');
  } finally {
    lock.releaseLock();
  }
}

/**
 * บันทึกข้อมูลแจ้งลา / ปฏิบัติราชการนอกพื้นที่
 */
function submitLeaveRequest(data) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, LEAVE_SHEET, LEAVE_HEADERS);

    const name = data && data.name ? String(data.name).trim() : '';
    const leaveType = data && data.leaveType ? String(data.leaveType).trim() : '';
    const startDate = data && data.startDate ? String(data.startDate).trim() : '';
    const endDate = data && data.endDate ? String(data.endDate).trim() : '';
    const reason = data && data.reason ? String(data.reason).trim().slice(0, 500) : '';
    const rawImage = data ? (data.imageBase64 || data.base64Image || '') : '';

    if (!name || !leaveType || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      throw new Error('กรุณากรอกข้อมูลการลา/ไปราชการให้ครบถ้วน');
    }
    if (endDate < startDate) {
      throw new Error('วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น');
    }

    const validNames = getNames();
    if (validNames.length > 0 && validNames.indexOf(name) === -1) {
      throw new Error('ไม่พบรายชื่อนี้ในทะเบียนเจ้าหน้าที่');
    }

    let docUrl = '';
    if (rawImage) {
      const blob = createImageBlobFromBase64_(rawImage, 'leave');
      docUrl = saveBlobToDrive_(blob);
    }

    const dayCount = countInclusiveDays_(startDate, endDate);
    const now = new Date();
    const rowData = [
      now,
      name,
      leaveType,
      startDate,
      endDate,
      dayCount,
      reason,
      docUrl,
      'รออนุมัติ',
      ''
    ];
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, rowData.length).setValues([rowData]);

    const displayRange = startDate === endDate
      ? formatThaiDateFromIso_(startDate)
      : `${formatThaiDateFromIso_(startDate)} – ${formatThaiDateFromIso_(endDate)} (${dayCount} วัน)`;

    try {
      let msg = `📝 <b>แจ้งลา / ปฏิบัติราชการนอกพื้นที่</b>\n`;
      msg += `👤 ชื่อ: ${escapeHtmlGas_(name)}\n`;
      msg += `📌 ประเภท: ${escapeHtmlGas_(leaveType)}\n`;
      msg += `📅 ช่วงวันที่: ${escapeHtmlGas_(displayRange)}\n`;
      if (reason) msg += `💬 รายละเอียด: ${escapeHtmlGas_(reason)}\n`;
      if (docUrl) msg += `📎 เอกสารแนบ: <a href="${getDriveViewUrl_(docUrl)}">เปิดดูเอกสาร</a>\n`;
      msg += `<i>(สถานะ: รออนุมัติ — สามารถจัดการได้ในหน้า Admin)</i>`;
      sendTelegramText(msg);
    } catch (tgErr) {
      console.error('Telegram leave notify error:', tgErr);
    }

    return {
      name: name,
      leaveType: leaveType,
      startDate: startDate,
      endDate: endDate,
      days: dayCount,
      displayRange: displayRange,
      status: 'รออนุมัติ'
    };
  } catch (error) {
    console.error('Error in submitLeaveRequest:', error);
    throw new Error(error.message || 'ไม่สามารถบันทึกข้อมูลการลาได้');
  } finally {
    lock.releaseLock();
  }
}

/**
 * ดึงประวัติรายการลงเวลาเข้า-ออกงานวันนี้
 */
function getTodayLogs() {
  const todayIso = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const logs = [];

  readAllAttendanceRows_()
    .filter(r => r.dateStr === todayIso)
    .forEach(r => {
      logs.push({
        category: 'ATTENDANCE',
        sortKey: r.time.getTime(),
        name: r.name,
        checkType: r.type,
        time: r.timeStr,
        role: r.role || '-',
        shift: r.shift || '-',
        workTime: r.workTime || '',
        checklist: r.checklist || '',
        note: r.note || '',
        distance: r.distance,
        imageUrl: r.imageUrl
      });
    });

  logs.sort((a, b) => b.sortKey - a.sortKey);
  return logs;
}

// =========================================================================
// ส่วนที่ 6: เฟส 2 — ระบบแจ้งเตือน Telegram & สรุปรายวัน
// =========================================================================

function getDriveViewUrl_(url) {
  const raw = sanitizeHttpUrl_(url);
  if (!raw) return '';
  const match = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match && raw.includes('drive.google.com')) {
    return `https://drive.google.com/file/d/${match[1]}/view`;
  }
  return raw;
}

function sendTelegramNotification_(name, type, time, lat, lng, imageUrl, workTime, photoBlob, meta) {
  const tg = getTelegramCredentials_();
  if (!tg.token || !tg.chatId) {
    console.log('ข้ามการส่ง Telegram เนื่องจากยังไม่ได้ตั้งค่าใน ScriptProperties');
    return;
  }

  const icon = type === 'เข้างาน' ? '🟢' : '🔴';
  const mapUrl = `https://www.google.com/maps?q=${encodeURIComponent(lat + ',' + lng)}`;
  const driveViewUrl = getDriveViewUrl_(imageUrl);
  const info = meta || {};

  let caption = `${icon} <b>แจ้งเตือนการ${escapeHtmlGas_(type)}</b>\n`;
  caption += `👤 ชื่อ: ${escapeHtmlGas_(name)}\n`;
  if (info.role && info.role !== '-') caption += `🪪 หน้าที่: ${escapeHtmlGas_(info.role)}\n`;
  if (info.shift) caption += `🕐 กะ/เวร: ${escapeHtmlGas_(info.shift)}\n`;
  caption += `🕒 เวลา: ${time} น.`;
  if (info.lateMinutes && info.lateMinutes > 0) {
    caption += ` <i>(สาย ${info.lateMinutes} นาที)</i>`;
  }
  caption += `\n`;
  if (workTime) caption += `⏱️ ระยะเวลาทำงาน: <b>${escapeHtmlGas_(workTime)}</b>\n`;
  if (info.distance) caption += `📏 ระยะห่างจุด: ${escapeHtmlGas_(info.distance)} ม.\n`;
  if (info.checklist) caption += `✅ เช็กลิสต์: ${escapeHtmlGas_(info.checklist)}\n`;
  if (info.note) caption += `📝 หมายเหตุ: ${escapeHtmlGas_(info.note)}\n`;
  caption += `📍 พิกัด: <a href="${mapUrl}">เปิดดูแผนที่</a>`;
  if (driveViewUrl) caption += ` | 📷 <a href="${driveViewUrl}">ดูภาพต้นฉบับ</a>`;

  const inlineRow = [{ text: '📍 เปิดดูแผนที่ GPS', url: mapUrl }];
  if (driveViewUrl) inlineRow.push({ text: '🖼️ ภาพต้นฉบับ (Drive)', url: driveViewUrl });
  const replyMarkup = { inline_keyboard: [inlineRow] };

  if (photoBlob) {
    if (sendTelegramPhoto(photoBlob, caption, replyMarkup)) {
      return;
    }
  }
  sendTelegramText(caption, replyMarkup);
}

function sendTelegramPhoto(photoBlob, caption, replyMarkup) {
  const tg = getTelegramCredentials_();
  if (!tg.token || !tg.chatId) return false;

  const payload = {
    chat_id: String(tg.chatId),
    caption: caption,
    parse_mode: 'HTML',
    photo: photoBlob
  };
  if (replyMarkup) {
    payload.reply_markup = JSON.stringify(replyMarkup);
  }

  try {
    const response = UrlFetchApp.fetch(
      'https://api.telegram.org/bot' + tg.token + '/sendPhoto',
      { method: 'post', payload: payload, muteHttpExceptions: true }
    );
    if (response.getResponseCode() !== 200) {
      console.error('Telegram sendPhoto Error (' + response.getResponseCode() + '):', response.getContentText());
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exception in sendTelegramPhoto:', err);
    return false;
  }
}

function sendTelegramText(message, replyMarkup) {
  const tg = getTelegramCredentials_();
  if (!tg.token || !tg.chatId) return false;

  const payload = {
    chat_id: String(tg.chatId),
    text: message,
    parse_mode: 'HTML',
    disable_web_page_preview: false
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  try {
    const response = UrlFetchApp.fetch(
      'https://api.telegram.org/bot' + tg.token + '/sendMessage',
      {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      }
    );
    if (response.getResponseCode() !== 200) {
      console.error('Telegram sendMessage Error (' + response.getResponseCode() + '):', response.getContentText());
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exception in sendTelegramText:', err);
    return false;
  }
}

function buildDailyTelegramMessage_(dateIso) {
  const summary = buildDashboardSummaryInternal_(dateIso);
  const nowStr = Utilities.formatDate(new Date(), TIMEZONE, 'HH:mm');

  let msg = `📊 <b>สรุปการปฏิบัติงานประจำวันที่ ${escapeHtmlGas_(summary.displayDate)}</b>\n`;
  msg += `<i>(ข้อมูล ณ เวลา ${nowStr} น. • หน่วยกู้ชีพ อบต.พลับพลาไชย)</i>\n`;
  msg += `━━━━━━━━━━━━━━━━━━\n`;
  msg += `👥 กำลังพลทั้งหมด: <b>${summary.totalStaff}</b> คน\n`;
  msg += `✅ มาปฏิบัติงาน: <b>${summary.checkInCount}</b> คน (กลางวัน ${summary.shiftSummary.day} / กลางคืน ${summary.shiftSummary.night})\n`;
  msg += `🚪 ลงเวลาออกครบ: <b>${summary.completedCount}</b> เวร\n`;
  msg += `⏳ ยังไม่ลงเวลาออก: <b>${summary.notCheckoutCount}</b> เวร\n`;
  if (summary.carryOverCount > 0) {
    msg += `🌙 เวรข้ามคืนจากเมื่อวาน: <b>${summary.carryOverCount}</b> รายการ\n`;
  }
  msg += `❌ ไม่พบข้อมูล / ยังไม่ลงเวลา: <b>${summary.absentCount}</b> คน\n`;

  if (summary.records.length > 0) {
    msg += `\n<b>รายละเอียดผู้เข้าเวร:</b>\n`;
    summary.records.forEach(r => {
      const icon = r.status === 'COMPLETED' ? '🟢' : (r.status === 'OVERNIGHT_OUT' ? '🌙' : '🟡');
      const roleTxt = r.role && r.role !== '-' ? ` [${r.role}]` : '';
      const outTxt = r.checkOutTime && r.checkOutTime !== '-' ? ` – ${r.checkOutTime}` : ' (กำลังปฏิบัติงาน)';
      msg += `${icon} ${escapeHtmlGas_(r.name)}${escapeHtmlGas_(roleTxt)} • ${escapeHtmlGas_(r.checkInTime)}${escapeHtmlGas_(outTxt)}\n`;
    });
  }

  if (summary.absentList.length > 0) {
    msg += `\n<b>ไม่พบข้อมูล (${summary.absentList.length} คน):</b>\n`;
    msg += summary.absentList.map(n => `• ${escapeHtmlGas_(n)}`).join('\n');
  }

  return msg;
}

/**
 * ส่งสรุปอัตโนมัติประจำวัน (สรุปยอดของเมื่อวาน ส่งทุกเช้าตามเวลา Trigger)
 */
function sendDailyReport() {
  try {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const dateIso = Utilities.formatDate(yesterday, TIMEZONE, 'yyyy-MM-dd');
    const msg = buildDailyTelegramMessage_(dateIso);
    const ok = sendTelegramText(msg);
    logAudit_('TELEGRAM', 'AUTO_DAILY_REPORT', dateIso, ok ? 'ส่งสำเร็จ' : 'ส่งไม่สำเร็จ/ยังไม่ได้ตั้งค่า');
  } catch (error) {
    console.error('Error in sendDailyReport:', error);
  }
}

/**
 * ส่งสรุปรายงานเข้า Telegram แบบกำหนดวันที่เองจากหน้า Dashboard (ต้องผ่าน PIN)
 */
function sendManualReport(dateStr, pin) {
  assertAdminPin_(pin);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '').trim())
    ? String(dateStr).trim()
    : Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');

  const tg = getTelegramCredentials_();
  if (!tg.token || !tg.chatId) {
    throw new Error('ยังไม่ได้ตั้งค่า TELEGRAM_BOT_TOKEN หรือ TELEGRAM_CHAT_ID ในหน้า Admin / ScriptProperties');
  }

  const msg = buildDailyTelegramMessage_(validDate);
  const ok = sendTelegramText(msg);
  if (!ok) {
    throw new Error('ส่งข้อความเข้า Telegram ไม่สำเร็จ กรุณาตรวจสอบ Token และ Chat ID ในหน้า Admin');
  }
  logAudit_('TELEGRAM', 'MANUAL_REPORT', validDate, 'ส่งรายงานเข้า Telegram จาก Dashboard');
  return { ok: true, dateStr: validDate };
}

// =========================================================================
// ส่วนที่ 7: เฟส 4 — Dashboard รายวัน / รายเดือน (จับคู่เวร 12 ชม. แม่นยำ)
// =========================================================================

/**
 * จับคู่รายการเข้างาน-ออกงานเป็น Shift Objects ตามลำดับเวลา
 * แก้ปัญหาข้อมูลทับกันกรณีลงเวลาหลายเวรในวันเดียว และรองรับเวรข้ามคืน
 */
function buildShiftSessions_(allRows, cfg) {
  const openByName = {};
  const sessions = [];

  allRows.forEach(row => {
    if (row.type === 'เข้างาน') {
      if (openByName[row.name]) {
        // มีเวรเก่าค้างอยู่ -> ปิดรายการเก่าเป็น INCOMPLETE ก่อนเปิดเวรใหม่
        sessions.push(openByName[row.name]);
      }
      openByName[row.name] = {
        inRowIndex: row.rowIndex,
        outRowIndex: null,
        name: row.name,
        role: row.role || '-',
        shift: row.shift || detectShiftFromDate_(row.time, cfg),
        checkInDate: row.time,
        checkInDateStr: row.dateStr,
        checkInTime: row.timeStr,
        checkInLat: row.lat,
        checkInLng: row.lng,
        checkInImg: row.imageUrl,
        distance: row.distance,
        checklist: row.checklist || '',
        note: row.note || '',
        lateMinutes: row.lateMinutes || 0,
        checkOutDate: null,
        checkOutDateStr: '',
        checkOutTime: '',
        checkOutLat: null,
        checkOutLng: null,
        checkOutImg: '',
        outNote: '',
        workTime: '',
        durationMs: 0,
        status: 'WORKING',
        isOvernightOut: false
      };
    } else if (row.type === 'ออกงาน') {
      const open = openByName[row.name];
      if (open && ((row.time - open.checkInDate) / (1000 * 60 * 60)) <= 24) {
        const ms = parseWorkTimeMs_(row.workTime, open.checkInDate, row.time);
        open.outRowIndex = row.rowIndex;
        open.checkOutDate = row.time;
        open.checkOutDateStr = row.dateStr;
        open.checkOutTime = row.timeStr;
        open.checkOutLat = row.lat;
        open.checkOutLng = row.lng;
        open.checkOutImg = row.imageUrl;
        open.outNote = row.note || '';
        open.workTime = row.workTime || calculateWorkTime_(open.checkInDate, row.time).display;
        open.durationMs = ms;
        open.status = 'COMPLETED';
        if (row.checklist && !open.checklist) open.checklist = row.checklist;
        if (row.checklist && open.checklist && row.checklist !== open.checklist) {
          open.outChecklist = row.checklist;
        }
        sessions.push(open);
        delete openByName[row.name];
      } else {
        sessions.push({
          inRowIndex: null,
          outRowIndex: row.rowIndex,
          name: row.name,
          role: row.role || '-',
          shift: row.shift || '-',
          checkInDate: null,
          checkInDateStr: '',
          checkInTime: '',
          checkInLat: null,
          checkInLng: null,
          checkInImg: '',
          distance: row.distance,
          checklist: row.checklist || '',
          note: row.note || '',
          lateMinutes: 0,
          checkOutDate: row.time,
          checkOutDateStr: row.dateStr,
          checkOutTime: row.timeStr,
          checkOutLat: row.lat,
          checkOutLng: row.lng,
          checkOutImg: row.imageUrl,
          outNote: '',
          workTime: row.workTime || '',
          durationMs: parseWorkTimeMs_(row.workTime, null, null),
          status: 'OVERNIGHT_OUT',
          isOvernightOut: true
        });
      }
    }
  });

  Object.values(openByName).forEach(s => sessions.push(s));
  return sessions;
}

function addDaysIso_(isoDate, offset) {
  const parts = isoDate.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2] + offset);
  return Utilities.formatDate(d, TIMEZONE, 'yyyy-MM-dd');
}

function buildDashboardSummaryInternal_(targetDateStr) {
  const cfg = getConfigInternal_();
  const now = new Date();
  const todayIso = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd');
  const dateFilter = (targetDateStr && /^\d{4}-\d{2}-\d{2}$/.test(String(targetDateStr).trim()))
    ? String(targetDateStr).trim()
    : todayIso;
  const yesterdayIso = addDaysIso_(dateFilter, -1);

  const staffNames = getNames();
  const allRows = readAllAttendanceRows_();
  const sessions = buildShiftSessions_(allRows, cfg);

  // เวรที่เริ่มในวันที่เลือก
  const daySessions = sessions.filter(s => s.checkInDateStr === dateFilter);

  // เวรข้ามวันจากเมื่อวาน (เข้าเมื่อวาน และยังค้างหรือออกวันนี้)
  const carryOverShifts = sessions
    .filter(s => s.checkInDateStr === yesterdayIso && (s.checkOutDateStr === dateFilter || s.status === 'WORKING'))
    .map(s => ({
      name: s.name,
      role: s.role,
      shift: s.shift,
      checkInTime: s.checkInTime,
      checkOutTime: s.checkOutTime || '-',
      workTime: s.workTime || '-',
      status: s.status,
      checkInImg: s.checkInImg,
      checkOutImg: s.checkOutImg,
      checkInLat: s.checkInLat,
      checkInLng: s.checkInLng,
      checkOutLat: s.checkOutLat,
      checkOutLng: s.checkOutLng,
      checklist: s.checklist,
      note: s.note
    }));

  // รายการออกงานแบบไม่มี check-in ต้นทางในวันที่เลือก
  const orphanOuts = sessions.filter(s => s.isOvernightOut && s.checkOutDateStr === dateFilter);

  const records = daySessions.concat(orphanOuts).map(s => ({
    name: s.name,
    role: s.role || '-',
    shift: s.shift || '-',
    checkInTime: s.checkInTime || '-',
    checkOutTime: s.checkOutTime || '-',
    workTime: s.workTime || '-',
    status: s.status,
    isOvernightOut: s.isOvernightOut,
    checkInImg: s.checkInImg,
    checkOutImg: s.checkOutImg,
    checkInLat: s.checkInLat,
    checkInLng: s.checkInLng,
    checkOutLat: s.checkOutLat,
    checkOutLng: s.checkOutLng,
    checklist: s.checklist || '',
    note: [s.note, s.outNote].filter(Boolean).join(' / '),
    lateMinutes: s.lateMinutes || 0
  }));

  const checkedInNameSet = {};
  const checkedOutNameSet = {};
  const roleCountMap = {};
  let dayShiftCount = 0;
  let nightShiftCount = 0;
  const notCheckoutList = [];

  daySessions.forEach(s => {
    checkedInNameSet[s.name] = true;
    if (s.status === 'COMPLETED') {
      checkedOutNameSet[s.name] = true;
    } else {
      const hoursElapsed = Number(((now - s.checkInDate) / (1000 * 60 * 60)).toFixed(1));
      notCheckoutList.push({
        name: s.name,
        role: s.role || '-',
        shift: s.shift || '-',
        checkInTime: s.checkInTime,
        hoursElapsed: hoursElapsed > 0 ? hoursElapsed : 0
      });
    }

    const rKey = s.role && s.role !== '-' ? s.role : 'ไม่ระบุหน้าที่';
    roleCountMap[rKey] = (roleCountMap[rKey] || 0) + 1;

    if (isDayShiftLabel_(s.shift, cfg)) dayShiftCount++;
    else nightShiftCount++;
  });

  orphanOuts.forEach(s => {
    checkedOutNameSet[s.name] = true;
  });

  const roleSummary = Object.keys(roleCountMap).map(role => ({ role: role, count: roleCountMap[role] }));

  const activeNameSet = {};
  Object.keys(checkedInNameSet).forEach(n => { activeNameSet[n] = true; });
  carryOverShifts.forEach(c => { activeNameSet[c.name] = true; });
  orphanOuts.forEach(o => { activeNameSet[o.name] = true; });

  const absentList = staffNames.filter(n => !activeNameSet[n]);
  const completedCount = daySessions.filter(s => s.status === 'COMPLETED').length;
  const checkInNamesCount = Object.keys(checkedInNameSet).length;
  const checkOutNamesCount = Object.keys(checkedOutNameSet).length;

  // แบ่งกลุ่มรายบุคคลแบบไม่ซ้ำสำหรับกราฟโดนัท (ผลรวมสอดคล้องกับจำนวนกำลังพลจริง)
  const workingPersonSet = {};
  const completedPersonSet = {};
  const carryOverPersonSet = {};
  daySessions.forEach(s => {
    if (s.status === 'COMPLETED') completedPersonSet[s.name] = true;
    else workingPersonSet[s.name] = true;
  });
  carryOverShifts.forEach(c => { carryOverPersonSet[c.name] = true; });
  orphanOuts.forEach(o => { carryOverPersonSet[o.name] = true; });

  const donutBreakdown = { completed: 0, working: 0, carryOver: 0, absent: 0 };
  const countedPeople = {};
  const allTrackedPeople = staffNames.slice();
  Object.keys(activeNameSet).forEach(n => {
    if (allTrackedPeople.indexOf(n) === -1) allTrackedPeople.push(n);
  });
  allTrackedPeople.forEach(n => {
    if (countedPeople[n]) return;
    countedPeople[n] = true;
    if (workingPersonSet[n]) donutBreakdown.working++;
    else if (completedPersonSet[n]) donutBreakdown.completed++;
    else if (carryOverPersonSet[n]) donutBreakdown.carryOver++;
    else donutBreakdown.absent++;
  });

  return {
    dateStr: dateFilter,
    displayDate: formatThaiDateFromIso_(dateFilter),
    generatedAt: Utilities.formatDate(now, TIMEZONE, 'HH:mm:ss'),
    isToday: dateFilter === todayIso,
    totalStaff: staffNames.length,
    checkInCount: checkInNamesCount,
    checkOutCount: checkOutNamesCount,
    completedCount: completedCount,
    notCheckoutCount: notCheckoutList.length,
    onLeaveCount: 0,
    carryOverCount: carryOverShifts.length,
    absentCount: absentList.length,
    donutBreakdown: donutBreakdown,
    shiftSummary: { day: dayShiftCount, night: nightShiftCount },
    roleSummary: roleSummary,
    carryOverShifts: carryOverShifts,
    notCheckoutList: notCheckoutList,
    onLeaveList: [],
    absentList: absentList,
    records: records,
    // คีย์ย้อนหลังเพื่อความเข้ากันได้
    notCheckout: notCheckoutList.map(x => x.name),
    updatedAt: Utilities.formatDate(now, TIMEZONE, 'HH:mm:ss')
  };
}

function getDashboardSummary(targetDateStr, pin) {
  assertAdminPin_(pin);
  try {
    return buildDashboardSummaryInternal_(targetDateStr);
  } catch (error) {
    console.error('Error in getDashboardSummary:', error);
    throw new Error('ไม่สามารถโหลดข้อมูล Dashboard ได้: ' + error.message);
  }
}

/**
 * สรุปรายเดือนสำหรับแท็บ "สรุปรายเดือน & ส่งออก Excel" ใน Dashboard
 */
function getMonthlySummary(yearMonthStr, pin) {
  assertAdminPin_(pin);
  try {
    const match = String(yearMonthStr || '').trim().match(/^(\d{4})-(\d{2})$/);
    const now = new Date();
    const yearAd = match ? parseInt(match[1], 10) : now.getFullYear();
    const monthNum = match ? parseInt(match[2], 10) : (now.getMonth() + 1);
    const ymStr = `${yearAd}-${String(monthNum).padStart(2, '0')}`;

    const cfg = getConfigInternal_();
    const staffNames = getNames();
    const sessions = buildShiftSessions_(readAllAttendanceRows_(), cfg);
    const monthSessions = sessions.filter(s => s.checkInDateStr && s.checkInDateStr.indexOf(ymStr) === 0);

    const map = {};
    staffNames.forEach(n => {
      map[n] = {
        name: n,
        totalShifts: 0,
        dayShifts: 0,
        nightShifts: 0,
        completedShifts: 0,
        incompleteShifts: 0,
        totalMs: 0,
        leaveDays: 0,
        leaveTypesMap: {},
        rolesMap: {}
      };
    });

    monthSessions.forEach(s => {
      if (!map[s.name]) {
        map[s.name] = {
          name: s.name,
          totalShifts: 0,
          dayShifts: 0,
          nightShifts: 0,
          completedShifts: 0,
          incompleteShifts: 0,
          totalMs: 0,
          leaveDays: 0,
          leaveTypesMap: {},
          rolesMap: {}
        };
      }
      const entry = map[s.name];
      entry.totalShifts++;
      if (isDayShiftLabel_(s.shift, cfg)) entry.dayShifts++;
      else entry.nightShifts++;

      if (s.status === 'COMPLETED') {
        entry.completedShifts++;
        entry.totalMs += s.durationMs;
      } else {
        entry.incompleteShifts++;
      }
      if (s.role && s.role !== '-') {
        entry.rolesMap[s.role] = (entry.rolesMap[s.role] || 0) + 1;
      }
    });

    let grandTotalShifts = 0;
    let grandIncomplete = 0;
    let grandTotalMs = 0;
    let grandLeaveDays = 0;

    const staffSummary = Object.values(map).map(item => {
      grandTotalShifts += item.totalShifts;
      grandIncomplete += item.incompleteShifts;
      grandTotalMs += item.totalMs;
      grandLeaveDays += item.leaveDays;

      return {
        name: item.name,
        totalShifts: item.totalShifts,
        dayShifts: item.dayShifts,
        nightShifts: item.nightShifts,
        completedShifts: item.completedShifts,
        incompleteShifts: item.incompleteShifts,
        totalHoursDisplay: formatMsAsThaiDuration_(item.totalMs),
        decimalHours: (item.totalMs / 3600000).toFixed(2),
        leaveDays: item.leaveDays,
        leaveSummary: Object.keys(item.leaveTypesMap).map(k => `${k} ${item.leaveTypesMap[k]} ว.`).join(', ') || '-',
        rolesSummary: Object.keys(item.rolesMap).map(k => `${k} (${item.rolesMap[k]})`).join(', ') || '-'
      };
    });

    staffSummary.sort((a, b) => b.totalShifts - a.totalShifts || a.name.localeCompare(b.name, 'th'));

    const detailedShifts = monthSessions.map(s => ({
      dateStr: formatThaiDateFromIso_(s.checkInDateStr),
      name: s.name,
      role: s.role || '-',
      shift: s.shift || '-',
      checkInTime: s.checkInTime || '-',
      checkOutTime: s.checkOutTime || '-',
      workTime: s.workTime || '-',
      checklist: s.checklist || '-',
      note: [s.note, s.outNote].filter(Boolean).join(' / ') || '-',
      status: s.status === 'COMPLETED' ? 'ลงเวลาครบ' : 'ยังไม่ลงเวลาออก'
    }));

    return {
      yearMonthStr: ymStr,
      displayMonth: `${THAI_MONTHS[monthNum - 1]} พ.ศ. ${yearAd + 543}`,
      grandTotalShifts: grandTotalShifts,
      grandHoursDisplay: formatMsAsThaiDuration_(grandTotalMs),
      grandIncomplete: grandIncomplete,
      grandLeaveDays: grandLeaveDays,
      staffSummary: staffSummary,
      detailedShifts: detailedShifts
    };
  } catch (error) {
    console.error('Error in getMonthlySummary:', error);
    throw new Error('ไม่สามารถประมวลผลสรุปรายเดือนได้: ' + error.message);
  }
}

/**
 * ดึงข้อมูลสรุปสำหรับ "ปฏิทินเวร 7 สีประจำวันของไทย" ในหน้า Dashboard ผู้บริหาร
 */
function getMonthlyCalendarData(yearMonthStr, pin) {
  assertAdminPin_(pin);
  try {
    const match = String(yearMonthStr || '').trim().match(/^(\d{4})-(\d{2})$/);
    const now = new Date();
    const yearAd = match ? parseInt(match[1], 10) : now.getFullYear();
    const monthNum = match ? parseInt(match[2], 10) : (now.getMonth() + 1);
    const ymStr = `${yearAd}-${String(monthNum).padStart(2, '0')}`;
    const daysInMonth = new Date(yearAd, monthNum, 0).getDate();
    const firstDayOfWeek = new Date(yearAd, monthNum - 1, 1).getDay(); // 0=อาทิตย์..6=เสาร์
    const monthStart = `${ymStr}-01`;
    const monthEnd = `${ymStr}-${String(daysInMonth).padStart(2, '0')}`;

    const cfg = getConfigInternal_();
    const sessions = buildShiftSessions_(readAllAttendanceRows_(), cfg);
    const monthSessions = sessions.filter(s => s.checkInDateStr && s.checkInDateStr.indexOf(ymStr) === 0);

    const days = {};
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${ymStr}-${String(d).padStart(2, '0')}`;
      days[iso] = {
        dateStr: iso,
        dayNum: d,
        dayShifts: 0,
        nightShifts: 0,
        totalShifts: 0,
        incompleteCount: 0,
        leaveCount: 0,
        staffList: [],
        leaveList: []
      };
    }

    monthSessions.forEach(s => {
      const bucket = days[s.checkInDateStr];
      if (!bucket) return;
      const isDay = isDayShiftLabel_(s.shift, cfg);
      if (isDay) bucket.dayShifts++;
      else bucket.nightShifts++;
      bucket.totalShifts++;
      if (s.status !== 'COMPLETED') bucket.incompleteCount++;
      bucket.staffList.push({
        name: s.name,
        role: s.role || '-',
        shiftType: isDay ? 'DAY' : 'NIGHT',
        shift: s.shift || '-',
        checkInTime: s.checkInTime || '-',
        checkOutTime: s.checkOutTime || '-',
        status: s.status
      });
    });

    return {
      yearMonthStr: ymStr,
      yearAd: yearAd,
      yearBe: yearAd + 543,
      monthNum: monthNum,
      displayMonth: `${THAI_MONTHS[monthNum - 1]} พ.ศ. ${yearAd + 543}`,
      daysInMonth: daysInMonth,
      firstDayOfWeek: firstDayOfWeek,
      todayIso: Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd'),
      days: days
    };
  } catch (error) {
    console.error('Error in getMonthlyCalendarData:', error);
    throw new Error('ไม่สามารถโหลดข้อมูลปฏิทินเวรได้: ' + error.message);
  }
}

// =========================================================================
// ส่วนที่ 8: เฟส 5 — รายงานราชการประจำเดือน A4 (Official Report)
// =========================================================================

function getMonthlyOfficialReport(pin, yearAd, monthNum) {
  assertAdminPin_(pin);
  try {
    const y = parseInt(yearAd, 10) || new Date().getFullYear();
    const m = Math.max(1, Math.min(12, parseInt(monthNum, 10) || (new Date().getMonth() + 1)));
    const ymStr = `${y}-${String(m).padStart(2, '0')}`;
    const monthStart = `${ymStr}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const monthEnd = `${ymStr}-${String(lastDay).padStart(2, '0')}`;

    const cfg = getConfigInternal_();
    const staffRecords = getStaffRecordsInternal_();
    const staffMetaMap = {};
    staffRecords.forEach(s => { staffMetaMap[s.name] = s; });

    const allRows = readAllAttendanceRows_();
    const sessions = buildShiftSessions_(allRows, cfg);
    const monthSessions = sessions.filter(s => s.checkInDateStr && s.checkInDateStr.indexOf(ymStr) === 0);
    const monthRawRows = allRows.filter(r => r.dateStr.indexOf(ymStr) === 0);

    const activeStaffNames = staffRecords.filter(s => s.isActive).map(s => s.name);
    const rowMap = {};

    activeStaffNames.forEach(name => {
      const meta = staffMetaMap[name];
      rowMap[name] = {
        name: name,
        position: (meta && meta.position) ? meta.position : ((meta && meta.defaultRole) ? meta.defaultRole : '-'),
        normalCheckIns: 0,
        offsiteCheckIns: 0,
        dayShifts: 0,
        nightShifts: 0,
        totalShifts: 0,
        onTimeCount: 0,
        lateCount: 0,
        totalLateMinutes: 0,
        forgotCheckoutCount: 0,
        leaveDays: 0,
        swapCount: 0,
        totalMs: 0,
        logs: []
      };
    });

    const ensureRow = (name) => {
      if (!rowMap[name]) {
        const meta = staffMetaMap[name];
        rowMap[name] = {
          name: name,
          position: (meta && meta.position) ? meta.position : ((meta && meta.defaultRole) ? meta.defaultRole : '-'),
          normalCheckIns: 0,
          offsiteCheckIns: 0,
          dayShifts: 0,
          nightShifts: 0,
          totalShifts: 0,
          onTimeCount: 0,
          lateCount: 0,
          totalLateMinutes: 0,
          forgotCheckoutCount: 0,
          leaveDays: 0,
          swapCount: 0,
          totalMs: 0,
          logs: []
        };
      }
      return rowMap[name];
    };

    monthSessions.forEach(s => {
      const rec = ensureRow(s.name);
      rec.normalCheckIns++;
      rec.totalShifts++;
      if (isDayShiftLabel_(s.shift, cfg)) rec.dayShifts++;
      else rec.nightShifts++;

      if (cfg.lateTrackingEnabled) {
        if (s.lateMinutes > 0) {
          rec.lateCount++;
          rec.totalLateMinutes += s.lateMinutes;
        } else {
          rec.onTimeCount++;
        }
      } else {
        rec.onTimeCount++;
      }

      if (s.status === 'COMPLETED') {
        rec.totalMs += s.durationMs;
      } else {
        rec.forgotCheckoutCount++;
      }
    });

    const rawLogsFormatted = monthRawRows.map(r => {
      const noteParts = [];
      if (r.role && r.role !== '-') noteParts.push('หน้าที่: ' + r.role);
      if (r.checklist) noteParts.push('เช็กลิสต์: ' + r.checklist);
      if (r.note) noteParts.push('หมายเหตุ: ' + r.note);

      const formatted = {
        dateStr: formatThaiDateFromIso_(r.dateStr),
        timeStr: r.timeStr,
        name: r.name,
        type: r.type,
        shift: r.shift || detectShiftFromDate_(r.time, cfg),
        lat: r.lat !== null ? r.lat : '',
        lng: r.lng !== null ? r.lng : '',
        distance: r.distance !== null ? r.distance : '',
        status: cfg.lateTrackingEnabled && r.type === 'เข้างาน' && r.lateMinutes > 0
          ? `มาสาย ${r.lateMinutes} นาที`
          : (r.statusText || 'ปกติ'),
        workTime: r.workTime || '-',
        note: noteParts.join(' | ') || '-',
        imageUrl: r.imageUrl || ''
      };
      ensureRow(r.name).logs.push(formatted);
      return formatted;
    });

    let totalShifts = 0;
    let totalMs = 0;
    const rows = Object.values(rowMap)
      .sort((a, b) => a.name.localeCompare(b.name, 'th'))
      .map((r, idx) => {
        totalShifts += r.totalShifts;
        totalMs += r.totalMs;
        return {
          no: idx + 1,
          name: r.name,
          position: r.position,
          normalCheckIns: r.normalCheckIns,
          offsiteCheckIns: r.offsiteCheckIns,
          dayShifts: r.dayShifts,
          nightShifts: r.nightShifts,
          totalShifts: r.totalShifts,
          onTimeCount: r.onTimeCount,
          lateCount: r.lateCount,
          totalLateMinutes: r.totalLateMinutes,
          forgotCheckoutCount: r.forgotCheckoutCount,
          leaveDays: r.leaveDays,
          swapCount: r.swapCount,
          totalWorkHHMM: formatMsAsHHMM_(r.totalMs),
          logs: r.logs
        };
      });

    return {
      monthTitle: `${THAI_MONTHS[m - 1]} พ.ศ. ${y + 543}`,
      yearAd: y,
      yearBe: y + 543,
      monthNum: m,
      printDateThai: formatThaiDate_(new Date()),
      lateTrackingEnabled: cfg.lateTrackingEnabled,
      totals: {
        staffCount: rows.length,
        totalShifts: totalShifts,
        totalWorkHHMM: formatMsAsHHMM_(totalMs),
        totalWorkReadable: formatMsAsThaiDuration_(totalMs)
      },
      rows: rows,
      rawLogs: rawLogsFormatted
    };
  } catch (error) {
    console.error('Error in getMonthlyOfficialReport:', error);
    throw new Error('ไม่สามารถสร้างรายงานประจำเดือนได้: ' + error.message);
  }
}

// =========================================================================
// ส่วนที่ 9: เฟส 4 & 5 — ระบบผู้ดูแลระบบ (Admin CRUD) และบำรุงรักษา (Maintenance)
// =========================================================================

function logAudit_(category, action, target, detail) {
  try {
    const sheet = getSpreadsheet_().getSheetByName(AUDIT_SHEET);
    if (!sheet) return;
    sheet.appendRow([
      new Date(),
      String(category || ''),
      String(action || ''),
      String(target || ''),
      String(detail || '')
    ]);
  } catch (ignore) {}
}

function getAdminOverview(pin) {
  assertAdminPin_(pin);
  const todayIso = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const summary = buildDashboardSummaryInternal_(todayIso);
  const leaves = readAllLeaveRows_();
  const pendingLeaves = leaves.filter(l => l.status === 'รออนุมัติ');
  const staff = getStaffRecordsInternal_();
  const cfg = getConfigInternal_();
  const triggerInfo = getDailyTriggerStatusInternal_();
  const unclosedTotalCount = buildShiftSessions_(readAllAttendanceRows_(), cfg)
    .filter(s => s.status === 'WORKING').length;

  const auditSheet = getSpreadsheet_().getSheetByName(AUDIT_SHEET);
  const recentAudit = [];
  if (auditSheet && auditSheet.getLastRow() >= 2) {
    const startRow = Math.max(2, auditSheet.getLastRow() - 9);
    const count = auditSheet.getLastRow() - startRow + 1;
    auditSheet.getRange(startRow, 1, count, 5).getValues().reverse().forEach(r => {
      const dt = parseSheetDate_(r[0]);
      recentAudit.push({
        time: dt ? Utilities.formatDate(dt, TIMEZONE, 'yyyy-MM-dd HH:mm') : '-',
        category: String(r[1] || ''),
        action: String(r[2] || ''),
        target: String(r[3] || ''),
        detail: String(r[4] || '')
      });
    });
  }

  const posBundle = getPositionChecklistsMapInternal_(cfg);

  return {
    today: summary,
    staffTotal: staff.length,
    staffActive: staff.filter(s => s.isActive).length,
    unclosedTotalCount: unclosedTotalCount,
    checklistItemCount: posBundle.fallback.length,
    checklistsByPosition: posBundle.map,
    pendingLeaveCount: pendingLeaves.length,
    hasTelegramConfigured: cfg.hasTelegramConfigured,
    pinConfigured: cfg.pinConfigured,
    trigger: triggerInfo,
    recentAudit: recentAudit
  };
}

// --- CRUD เช็กลิสต์ความพร้อมรถ/อุปกรณ์ แยกตามตำแหน่ง (ชีต position_checklists) ---
function getPositionChecklists(pin) {
  assertAdminPin_(pin);
  const cfg = getConfigInternal_();
  const posBundle = getPositionChecklistsMapInternal_(cfg);
  const rows = readPositionChecklistsInternal_();
  return {
    rows: rows,
    positions: posBundle.positions
  };
}

function savePositionChecklistItem(pin, payload) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, POSITION_CHECKLIST_SHEET, POSITION_CHECKLIST_HEADERS);
    // หากชีตเพิ่งสร้างใหม่แต่ยังไม่มีข้อมูลตั้งต้น ให้เติมก่อนเพื่อให้แก้ไขได้ต่อเนื่อง
    if (sheet.getLastRow() < 2 && payload && payload.seedIfEmpty) {
      sheet.getRange(2, 1, DEFAULT_POSITION_CHECKLISTS.length, 3).setValues(DEFAULT_POSITION_CHECKLISTS);
    }

    const position = String(payload && payload.position || '').trim();
    const item = String(payload && payload.item || '').trim();
    const status = String(payload && payload.status || 'ใช้งาน').trim() === 'พักงาน' ? 'พักงาน' : 'ใช้งาน';
    const rowIndex = payload && payload.rowIndex ? parseInt(payload.rowIndex, 10) : 0;

    if (!position) throw new Error('กรุณาระบุชื่อตำแหน่ง');
    if (!item) throw new Error('กรุณากรอกรายการเช็กลิสต์');

    if (rowIndex >= 2 && rowIndex <= sheet.getLastRow()) {
      const prevItem = String(sheet.getRange(rowIndex, 2).getValue() || '').trim();
      if (payload.expectedItem && prevItem !== String(payload.expectedItem).trim()) {
        throw new Error('ข้อมูลแถวมีการเปลี่ยนแปลง กรุณารีเฟรชแล้วลองใหม่');
      }
      sheet.getRange(rowIndex, 1, 1, 3).setValues([[position, item, status]]);
      logAudit_('CHECKLIST', 'UPDATE', position, `${item} (${status})`);
      return { ok: true, action: 'updated' };
    }

    sheet.getRange(sheet.getLastRow() + 1, 1, 1, 3).setValues([[position, item, status]]);
    logAudit_('CHECKLIST', 'ADD', position, item);
    return { ok: true, action: 'added' };
  } finally {
    lock.releaseLock();
  }
}

function deletePositionChecklistItem(pin, rowIndex, expectedItem) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getSpreadsheet_().getSheetByName(POSITION_CHECKLIST_SHEET);
    const r = parseInt(rowIndex, 10);
    if (!sheet || isNaN(r) || r < 2 || r > sheet.getLastRow()) {
      throw new Error('ไม่พบแถวรายการเช็กลิสต์ที่ต้องการลบ');
    }
    const actualPos = String(sheet.getRange(r, 1).getValue() || '').trim();
    const actualItem = String(sheet.getRange(r, 2).getValue() || '').trim();
    if (expectedItem && actualItem !== String(expectedItem).trim()) {
      throw new Error('ข้อมูลแถวมีการเปลี่ยนแปลง กรุณารีเฟรชแล้วลองใหม่');
    }
    sheet.deleteRow(r);
    logAudit_('CHECKLIST', 'DELETE', actualPos, actualItem);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// --- CRUD บุคลากร ---
function getStaffList(pin) {
  assertAdminPin_(pin);
  return getStaffRecordsInternal_();
}

function saveStaffMember(pin, payload) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = ensureSheetWithHeaders_(getSpreadsheet_(), NAME_SHEET, NAME_HEADERS);
    const name = String(payload && payload.name || '').trim();
    const position = String(payload && payload.position || '').trim();
    const defaultRole = String(payload && payload.defaultRole || '').trim();
    const status = String(payload && payload.status || 'ใช้งาน').trim() === 'พักงาน' ? 'พักงาน' : 'ใช้งาน';
    const rowIndex = payload && payload.rowIndex ? parseInt(payload.rowIndex, 10) : 0;

    if (!name) throw new Error('กรุณากรอกชื่อ-นามสกุล');

    if (rowIndex >= 2 && rowIndex <= sheet.getLastRow()) {
      const prevName = String(sheet.getRange(rowIndex, 1).getValue() || '').trim();
      if (payload.expectedName && prevName !== String(payload.expectedName).trim()) {
        throw new Error('ข้อมูลแถวมีการเปลี่ยนแปลง กรุณารีเฟรชแล้วลองใหม่');
      }
      sheet.getRange(rowIndex, 1, 1, 4).setValues([[name, position, defaultRole, status]]);
      logAudit_('STAFF', 'UPDATE', name, `เดิม=${prevName}, ตำแหน่ง=${position}, สถานะ=${status}`);
      return { ok: true, action: 'updated', name: name };
    }

    const existing = getStaffRecordsInternal_().find(s => s.name === name);
    if (existing) throw new Error('มีรายชื่อนี้อยู่ในระบบแล้ว');

    sheet.getRange(sheet.getLastRow() + 1, 1, 1, 4).setValues([[name, position, defaultRole, status]]);
    logAudit_('STAFF', 'ADD', name, `ตำแหน่ง=${position}, หน้าที่=${defaultRole}`);
    return { ok: true, action: 'added', name: name };
  } finally {
    lock.releaseLock();
  }
}

function deleteStaffMember(pin, rowIndex, expectedName) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getSpreadsheet_().getSheetByName(NAME_SHEET);
    const r = parseInt(rowIndex, 10);
    if (!sheet || isNaN(r) || r < 2 || r > sheet.getLastRow()) {
      throw new Error('ไม่พบแถวรายชื่อที่ต้องการลบ');
    }
    const actualName = String(sheet.getRange(r, 1).getValue() || '').trim();
    if (expectedName && actualName !== String(expectedName).trim()) {
      throw new Error('ข้อมูลแถวมีการเปลี่ยนแปลง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่');
    }
    sheet.deleteRow(r);
    logAudit_('STAFF', 'DELETE', actualName, 'ลบรายชื่อออกจากชีต name');
    return { ok: true, name: actualName };
  } finally {
    lock.releaseLock();
  }
}

// --- ตั้งค่าระบบ & Telegram & PIN ---
function getSystemSettings(pin) {
  assertAdminPin_(pin);
  const cfg = getConfigInternal_();
  const tg = getTelegramCredentials_();
  return {
    maxDistance: cfg.maxDistance,
    targetLatitude: cfg.targetLatitude,
    targetLongitude: cfg.targetLongitude,
    isConfigured: cfg.isConfigured,
    rolesText: cfg.roles.join(', '),
    leaveTypesText: cfg.leaveTypes.join(', '),
    checklistText: cfg.checklistItems.join(', '),
    lateTrackingEnabled: cfg.lateTrackingEnabled,
    lateGraceMinutes: cfg.lateGraceMinutes,
    dayShiftStart: cfg.shifts[0].start,
    dayShiftEnd: cfg.shifts[0].end,
    nightShiftStart: cfg.shifts[1].start,
    nightShiftEnd: cfg.shifts[1].end,
    reportHour: cfg.reportHour,
    hasTelegramToken: Boolean(tg.token),
    telegramTokenMasked: tg.token ? (tg.token.slice(0, 6) + '••••••' + tg.token.slice(-4)) : '',
    telegramChatId: tg.chatId,
    spreadsheetId: getSpreadsheetId_(),
    driveFolderId: getDriveFolderId_()
  };
}

function saveSystemSettings(pin, payload) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = getSpreadsheet_();
    let sheet = ss.getSheetByName(DATA_LIST_SHEET);
    if (!sheet) sheet = ss.insertSheet(DATA_LIST_SHEET);

    const maxDistance = Number(payload.maxDistance);
    const lat = parseFloat(payload.targetLatitude);
    const lng = parseFloat(payload.targetLongitude);
    if (isNaN(maxDistance) || maxDistance <= 0) {
      throw new Error('ระยะห่างสูงสุดต้องเป็นตัวเลขมากกว่า 0');
    }
    if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new Error('พิกัดละติจูด/ลองจิจูดไม่ถูกต้อง');
    }

    const dayStart = normalizeHHMM_(payload.dayShiftStart, DEFAULT_DAY_SHIFT_START);
    const dayEnd = normalizeHHMM_(payload.dayShiftEnd, DEFAULT_DAY_SHIFT_END);
    const nightStart = normalizeHHMM_(payload.nightShiftStart, DEFAULT_NIGHT_SHIFT_START);
    const nightEnd = normalizeHHMM_(payload.nightShiftEnd, DEFAULT_NIGHT_SHIFT_END);
    const parsedReportHour = parseInt(payload.reportHour, 10);
    const reportHour = Math.max(0, Math.min(23, isNaN(parsedReportHour) ? DEFAULT_REPORT_HOUR : parsedReportHour));
    const parsedGrace = parseInt(payload.lateGraceMinutes, 10);
    const grace = Math.max(0, Math.min(180, isNaN(parsedGrace) ? 0 : parsedGrace));

    const existingLeaveVal = String(sheet.getRange('B5').getValue() || '').trim();
    const rows = [
      ['ระยะห่างสูงสุด (เมตร)', maxDistance],
      ['พิกัดเป้าหมาย (Lat, Lng)', `${lat}, ${lng}`],
      ['รหัส PIN ผู้บริหาร', '(เก็บใน ScriptProperties)'],
      ['หน้าที่ปฏิบัติงาน (คั่นด้วย ,)', String(payload.rolesText || '').trim() || DEFAULT_ROLES.join(', ')],
      ['ประเภทการลา/ไปราชการ (คั่นด้วย ,)', String(payload.leaveTypesText || '').trim() || existingLeaveVal || DEFAULT_LEAVE_TYPES.join(', ')],
      ['รายการเช็กลิสต์รถ/อุปกรณ์ (คั่นด้วย ,)', String(payload.checklistText || '').trim() || DEFAULT_CHECKLIST_ITEMS.join(', ')],
      ['เปิดนับมาสาย (true/false)', payload.lateTrackingEnabled ? 'true' : 'false'],
      ['ผ่อนผันมาสาย (นาที)', grace],
      ['เวรกลางวัน (เริ่ม-สิ้นสุด)', `${dayStart}-${dayEnd}`],
      ['เวรกลางคืน (เริ่ม-สิ้นสุด)', `${nightStart}-${nightEnd}`],
      ['ชั่วโมงส่งรายงาน Telegram รายวัน (0-23)', reportHour]
    ];
    sheet.getRange(1, 1, rows.length, 2).setValues(rows);
    sheet.getRange(1, 1, rows.length, 1).setFontWeight('bold');

    // อัปเดต Telegram ใน ScriptProperties (ถ้าเว้นช่อง Token ว่างไว้จะคง Token เดิม)
    const props = getScriptProps_();
    const newProps = {};
    if (String(payload.telegramBotToken || '').trim()) {
      newProps[PROP_TELEGRAM_TOKEN] = String(payload.telegramBotToken).trim();
    }
    if (typeof payload.telegramChatId !== 'undefined') {
      newProps[PROP_TELEGRAM_CHAT_ID] = String(payload.telegramChatId || '').trim();
    }
    if (Object.keys(newProps).length > 0) {
      props.setProperties(newProps);
    }

    installDailyReportTriggerInternal_(reportHour);
    logAudit_('SETTINGS', 'SAVE_SETTINGS', 'data_list', `รัศมี=${maxDistance}ม., ส่งสรุป=${reportHour}:00`);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function changeAdminPin(currentPin, newPin) {
  assertAdminPin_(currentPin);
  storeAdminPinHash_(newPin);
  logAudit_('SECURITY', 'CHANGE_ADMIN_PIN', 'ADMIN_PIN', 'เปลี่ยนรหัส PIN ผู้บริหารผ่านหน้า Admin');
  return { ok: true };
}

// --- จัดการข้อมูลลงเวลา & ปิดเวรลืมลงออก ---
function getAttendanceForAdmin(pin, dateStr, keyword) {
  assertAdminPin_(pin);
  const kw = String(keyword || '').trim().toLowerCase();
  let rows = readAllAttendanceRows_();

  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) {
    const d = String(dateStr).trim();
    rows = rows.filter(r => r.dateStr === d);
  }
  if (kw) {
    rows = rows.filter(r =>
      r.name.toLowerCase().includes(kw) ||
      r.role.toLowerCase().includes(kw) ||
      r.note.toLowerCase().includes(kw)
    );
  }

  // หาเวรเข้างานที่ยังไม่ได้ปิดภายใน 7 วันล่าสุดเพื่อให้แอดมินปิดเวรได้สะดวก
  const cfg = getConfigInternal_();
  const sessions = buildShiftSessions_(readAllAttendanceRows_(), cfg);
  const unclosed = sessions
    .filter(s => s.status === 'WORKING')
    .sort((a, b) => b.checkInDate - a.checkInDate)
    .slice(0, 50)
    .map(s => ({
      inRowIndex: s.inRowIndex,
      name: s.name,
      role: s.role,
      shift: s.shift,
      checkInDateStr: s.checkInDateStr,
      checkInDisplay: formatThaiDateFromIso_(s.checkInDateStr) + ' ' + s.checkInTime.slice(0, 5) + ' น.',
      checkInTime: s.checkInTime,
      checkInLat: s.checkInLat,
      checkInLng: s.checkInLng
    }));

  return {
    rows: rows.reverse().slice(0, 200).map(r => ({
      rowIndex: r.rowIndex,
      dateStr: r.dateStr,
      displayDate: formatThaiDateFromIso_(r.dateStr),
      timeStr: r.timeStr,
      name: r.name,
      type: r.type,
      role: r.role,
      shift: r.shift,
      distance: r.distance,
      workTime: r.workTime,
      checklist: r.checklist,
      note: r.note,
      imageUrl: r.imageUrl,
      lat: r.lat,
      lng: r.lng,
      editedBy: r.editedBy
    })),
    unclosedShifts: unclosed
  };
}

function closeForgotShift(pin, payload) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, DATA_SHEET, DATA_CHECK_HEADERS);

    const inRowIndex = parseInt(payload.inRowIndex, 10);
    const expectedName = String(payload.name || '').trim();
    const outDateStr = String(payload.outDateStr || '').trim();
    const outTimeStr = String(payload.outTimeStr || '').trim();
    const adminNote = String(payload.note || 'ปิดเวรย้อนหลังโดยผู้ดูแลระบบ').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(outDateStr) || !/^\d{1,2}:\d{2}(:\d{2})?$/.test(outTimeStr)) {
      throw new Error('รูปแบบวันที่หรือเวลาออกงานไม่ถูกต้อง');
    }

    const allRows = readAllAttendanceRows_();
    const inRow = allRows.find(r => r.rowIndex === inRowIndex && r.type === 'เข้างาน');
    if (!inRow) throw new Error('ไม่พบรายการเข้างานต้นทาง');
    if (expectedName && inRow.name !== expectedName) {
      throw new Error('ข้อมูลรายการมีการเปลี่ยนแปลง กรุณารีเฟรชแล้วลองใหม่');
    }

    const dp = outDateStr.split('-').map(Number);
    const tp = outTimeStr.split(':').map(Number);
    const outDate = new Date(dp[0], dp[1] - 1, dp[2], tp[0], tp[1], tp[2] || 0);
    if (outDate <= inRow.time) {
      throw new Error('เวลาออกงานต้องมากกว่าเวลาเข้างาน');
    }
    if ((outDate - inRow.time) > (24 * 60 * 60 * 1000)) {
      throw new Error('เวลาออกงานต้องไม่เกิน 24 ชั่วโมงนับจากเวลาเข้างาน เพื่อให้จับคู่กับเวรต้นทางได้อย่างถูกต้อง');
    }

    const wt = calculateWorkTime_(inRow.time, outDate);
    const rowData = [
      outDate,
      inRow.name,
      'ออกงาน',
      inRow.lat !== null ? inRow.lat : '',
      inRow.lng !== null ? inRow.lng : '',
      'ปิดเวรโดยแอดมิน',
      '',
      wt.display,
      inRow.role || '-',
      inRow.distance !== null ? inRow.distance : '',
      inRow.shift || '',
      '',
      adminNote,
      0,
      'Admin (' + Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm') + ')'
    ];

    sheet.getRange(sheet.getLastRow() + 1, 1, 1, rowData.length).setValues([rowData]);
    logAudit_('ATTENDANCE', 'CLOSE_SHIFT', inRow.name, `ออก=${outDateStr} ${outTimeStr}, รวม=${wt.display}`);
    return { ok: true, workTime: wt.display };
  } finally {
    lock.releaseLock();
  }
}

function updateAttendanceRecord(pin, payload) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = ensureSheetWithHeaders_(getSpreadsheet_(), DATA_SHEET, DATA_CHECK_HEADERS);
    const r = parseInt(payload.rowIndex, 10);
    if (isNaN(r) || r < 2 || r > sheet.getLastRow()) {
      throw new Error('ไม่พบแถวข้อมูลที่ต้องการแก้ไข');
    }
    const actualName = String(sheet.getRange(r, 2).getValue() || '').trim();
    if (payload.expectedName && actualName !== String(payload.expectedName).trim()) {
      throw new Error('ข้อมูลแถวมีการเปลี่ยนแปลง กรุณารีเฟรชแล้วลองใหม่');
    }

    if (typeof payload.role !== 'undefined') sheet.getRange(r, 9).setValue(String(payload.role || '').trim());
    if (typeof payload.shift !== 'undefined') sheet.getRange(r, 11).setValue(String(payload.shift || '').trim());
    if (typeof payload.checklist !== 'undefined') sheet.getRange(r, 12).setValue(String(payload.checklist || '').trim());
    if (typeof payload.note !== 'undefined') sheet.getRange(r, 13).setValue(String(payload.note || '').trim());
    sheet.getRange(r, 15).setValue('Admin (' + Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm') + ')');

    logAudit_('ATTENDANCE', 'UPDATE', actualName, `แก้ไขแถว ${r}`);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function deleteAttendanceRecord(pin, rowIndex, expectedName) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getSpreadsheet_().getSheetByName(DATA_SHEET);
    const r = parseInt(rowIndex, 10);
    if (!sheet || isNaN(r) || r < 2 || r > sheet.getLastRow()) {
      throw new Error('ไม่พบแถวข้อมูลที่ต้องการลบ');
    }
    const actualName = String(sheet.getRange(r, 2).getValue() || '').trim();
    const actualType = String(sheet.getRange(r, 3).getValue() || '').trim();
    if (expectedName && actualName !== String(expectedName).trim()) {
      throw new Error('ข้อมูลแถวมีการเปลี่ยนแปลง กรุณารีเฟรชแล้วลองใหม่');
    }
    sheet.deleteRow(r);
    logAudit_('ATTENDANCE', 'DELETE', actualName, `ลบแถว ${r} (${actualType})`);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// --- จัดการใบลา / ไปราชการ ---
function getLeaveRequestsForAdmin(pin, statusFilter) {
  assertAdminPin_(pin);
  const f = String(statusFilter || 'ALL').trim();
  const rows = readAllLeaveRows_().reverse();
  const filtered = f === 'ALL' ? rows : rows.filter(r => r.status === f);
  return filtered.map(l => ({
    rowIndex: l.rowIndex,
    createdStr: l.createdStr,
    name: l.name,
    leaveType: l.leaveType,
    startDate: l.startDate,
    endDate: l.endDate,
    displayRange: l.startDate === l.endDate
      ? formatThaiDateFromIso_(l.startDate)
      : `${formatThaiDateFromIso_(l.startDate)} – ${formatThaiDateFromIso_(l.endDate)}`,
    days: l.days,
    reason: l.reason,
    docUrl: l.docUrl,
    status: l.status,
    adminNote: l.adminNote
  }));
}

function updateLeaveStatus(pin, rowIndex, expectedName, newStatus, adminNote) {
  assertAdminPin_(pin);
  const allowed = ['อนุมัติ', 'ไม่อนุมัติ', 'รออนุมัติ'];
  if (allowed.indexOf(newStatus) === -1) throw new Error('สถานะไม่ถูกต้อง');

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getSpreadsheet_().getSheetByName(LEAVE_SHEET);
    const r = parseInt(rowIndex, 10);
    if (!sheet || isNaN(r) || r < 2 || r > sheet.getLastRow()) {
      throw new Error('ไม่พบรายการใบลา');
    }
    const actualName = String(sheet.getRange(r, 2).getValue() || '').trim();
    if (expectedName && actualName !== String(expectedName).trim()) {
      throw new Error('ข้อมูลมีการเปลี่ยนแปลง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่');
    }
    const stamp = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm');
    const noteText = adminNote ? `${adminNote} (${stamp})` : `ดำเนินการเมื่อ ${stamp}`;
    sheet.getRange(r, 9, 1, 2).setValues([[newStatus, noteText]]);
    logAudit_('LEAVE', 'UPDATE_STATUS', actualName, `แถว ${r} -> ${newStatus}`);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function deleteLeaveRequest(pin, rowIndex, expectedName) {
  assertAdminPin_(pin);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getSpreadsheet_().getSheetByName(LEAVE_SHEET);
    const r = parseInt(rowIndex, 10);
    if (!sheet || isNaN(r) || r < 2 || r > sheet.getLastRow()) {
      throw new Error('ไม่พบรายการใบลา');
    }
    const actualName = String(sheet.getRange(r, 2).getValue() || '').trim();
    if (expectedName && actualName !== String(expectedName).trim()) {
      throw new Error('ข้อมูลมีการเปลี่ยนแปลง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่');
    }
    sheet.deleteRow(r);
    logAudit_('LEAVE', 'DELETE', actualName, `ลบใบลาแถว ${r}`);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// --- Maintenance & Diagnostics (เฟส 5) ---
function testTelegramConnection(pin) {
  assertAdminPin_(pin);
  const tg = getTelegramCredentials_();
  if (!tg.token || !tg.chatId) {
    throw new Error('ยังไม่ได้ตั้งค่า TELEGRAM_BOT_TOKEN หรือ TELEGRAM_CHAT_ID ใน ScriptProperties');
  }

  let botName = '';
  try {
    const meRes = UrlFetchApp.fetch('https://api.telegram.org/bot' + tg.token + '/getMe', { muteHttpExceptions: true });
    const meJson = JSON.parse(meRes.getContentText() || '{}');
    if (meRes.getResponseCode() !== 200 || !meJson.ok) {
      throw new Error('Bot Token ไม่ถูกต้อง: ' + (meJson.description || meRes.getResponseCode()));
    }
    botName = meJson.result && meJson.result.username ? '@' + meJson.result.username : 'Bot';
  } catch (err) {
    throw new Error('ตรวจสอบ Bot Token ไม่สำเร็จ: ' + err.message);
  }

  const nowStr = Utilities.formatDate(new Date(), TIMEZONE, 'HH:mm:ss');
  const sent = sendTelegramText(
    `🔔 <b>ทดสอบการเชื่อมต่อ Telegram สำเร็จ</b>\n🤖 บอท: ${escapeHtmlGas_(botName)}\n🕒 เวลา: ${nowStr} น.\n<i>ระบบลงเวลาปฏิบัติงาน หน่วยกู้ชีพ อบต.พลับพลาไชย</i>`
  );
  if (!sent) {
    throw new Error(`Bot (${botName}) เชื่อมต่อได้ แต่ส่งข้อความเข้า Chat ID ${tg.chatId} ไม่สำเร็จ (ตรวจสอบว่าเชิญบอทเข้ากลุ่มแล้ว)`);
  }
  logAudit_('MAINTENANCE', 'TEST_TELEGRAM', botName, 'ส่งข้อความทดสอบสำเร็จ');
  return { ok: true, botName: botName };
}

function getDailyTriggerStatusInternal_() {
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendDailyReport');
  return {
    installed: triggers.length > 0,
    count: triggers.length,
    configuredHour: getConfigInternal_().reportHour
  };
}

function manageDailyTrigger(pin, action, hour) {
  assertAdminPin_(pin);
  if (action === 'install') {
    const h = installDailyReportTriggerInternal_(hour);
    const sheet = getSpreadsheet_().getSheetByName(DATA_LIST_SHEET);
    if (sheet) sheet.getRange(11, 2).setValue(h);
    logAudit_('MAINTENANCE', 'INSTALL_TRIGGER', 'sendDailyReport', `ทุกวันเวลา ${h}:00 น.`);
    return { ok: true, message: `ติดตั้ง Trigger รายงานรายวันเวลา ${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59 น. เรียบร้อย`, status: getDailyTriggerStatusInternal_() };
  }
  if (action === 'delete') {
    ScriptApp.getProjectTriggers().forEach(t => {
      if (t.getHandlerFunction() === 'sendDailyReport') ScriptApp.deleteTrigger(t);
    });
    logAudit_('MAINTENANCE', 'DELETE_TRIGGER', 'sendDailyReport', 'ลบ Trigger รายงานรายวัน');
    return { ok: true, message: 'ลบ Trigger ส่งรายงานอัตโนมัติเรียบร้อยแล้ว', status: getDailyTriggerStatusInternal_() };
  }
  if (action === 'run_now') {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const dateIso = Utilities.formatDate(yesterday, TIMEZONE, 'yyyy-MM-dd');
    sendManualReport(dateIso, pin);
    return { ok: true, message: `ส่งรายงานสรุปเมื่อวาน (${formatThaiDateFromIso_(dateIso)}) เรียบร้อยแล้ว`, status: getDailyTriggerStatusInternal_() };
  }
  return { ok: true, status: getDailyTriggerStatusInternal_() };
}

function runSystemHealthCheck(pin) {
  assertAdminPin_(pin);
  const checks = [];
  const ss = getSpreadsheet_();

  const sheetSpecs = [
    { name: DATA_SHEET, minCols: DATA_CHECK_HEADERS.length },
    { name: NAME_SHEET, minCols: NAME_HEADERS.length },
    { name: DATA_LIST_SHEET, minCols: 2 },
    { name: POSITION_CHECKLIST_SHEET, minCols: POSITION_CHECKLIST_HEADERS.length },
    { name: AUDIT_SHEET, minCols: AUDIT_HEADERS.length }
  ];

  sheetSpecs.forEach(spec => {
    const sh = ss.getSheetByName(spec.name);
    if (!sh) {
      checks.push({ label: `ชีต ${spec.name}`, status: 'ERROR', detail: 'ไม่พบแผ่นงาน กรุณารัน setupSystem()' });
    } else {
      checks.push({
        label: `ชีต ${spec.name}`,
        status: sh.getLastColumn() >= spec.minCols ? 'OK' : 'WARN',
        detail: `${Math.max(0, sh.getLastRow() - 1)} แถวข้อมูล • ${sh.getLastColumn()} คอลัมน์`
      });
    }
  });

  // ตรวจ Drive Folder
  try {
    const folder = DriveApp.getFolderById(getDriveFolderId_());
    checks.push({ label: 'โฟลเดอร์ Google Drive', status: 'OK', detail: `เข้าถึงได้: ${folder.getName()}` });
  } catch (e) {
    checks.push({ label: 'โฟลเดอร์ Google Drive', status: 'ERROR', detail: e.message });
  }

  // ตรวจพิกัด GPS
  const cfg = getConfigInternal_();
  checks.push({
    label: 'พิกัดพื้นที่ GPS',
    status: cfg.isConfigured ? 'OK' : 'ERROR',
    detail: cfg.isConfigured ? `${cfg.targetLatitude}, ${cfg.targetLongitude} (รัศมี ${cfg.maxDistance} ม.)` : 'ยังไม่ได้ตั้งค่าใน data_list!B2'
  });

  // ตรวจ Secrets ใน ScriptProperties
  checks.push({
    label: 'Admin PIN (ScriptProperties)',
    status: cfg.pinConfigured ? 'OK' : 'ERROR',
    detail: cfg.pinConfigured ? 'เข้ารหัส SHA-256 + Salt แล้ว' : 'ยังไม่ได้ตั้งค่า'
  });

  checks.push({
    label: 'Telegram Bot (ScriptProperties)',
    status: cfg.hasTelegramConfigured ? 'OK' : 'WARN',
    detail: cfg.hasTelegramConfigured ? 'ตั้งค่า Token และ Chat ID แล้ว (กดทดสอบเพื่อยืนยัน)' : 'ยังไม่ได้ตั้งค่า Token/Chat ID'
  });

  // ตรวจ Trigger
  const trig = getDailyTriggerStatusInternal_();
  checks.push({
    label: 'Trigger ส่งรายงานรายวัน',
    status: trig.installed ? 'OK' : 'WARN',
    detail: trig.installed ? `ติดตั้งแล้ว ${trig.count} ตัว (เวลา ${String(trig.configuredHour).padStart(2, '0')}:00 น.)` : 'ยังไม่ได้ติดตั้ง Trigger'
  });

  return {
    checkedAt: Utilities.formatDate(new Date(), TIMEZONE, 'HH:mm:ss'),
    checks: checks
  };
}

/**
 * ย้ายข้อมูลเก่าของปี ค.ศ. ที่ระบุไปเก็บในชีต archive_YYYY อย่างปลอดภัย
 */
function archiveYearData(pin, yearAd) {
  assertAdminPin_(pin);
  const y = parseInt(yearAd, 10);
  const currentYear = new Date().getFullYear();
  if (isNaN(y) || y < 2020 || y >= currentYear) {
    throw new Error(`อนุญาตให้ Archive ได้เฉพาะปีก่อนหน้าปีปัจจุบัน (${currentYear}) เท่านั้น`);
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss = getSpreadsheet_();
    const dataSheet = ss.getSheetByName(DATA_SHEET);
    if (!dataSheet || dataSheet.getLastRow() < 2) {
      return { ok: true, movedCount: 0, message: 'ไม่มีข้อมูลให้ย้าย' };
    }

    const lastCol = Math.max(DATA_CHECK_HEADERS.length, dataSheet.getLastColumn());
    const allValues = dataSheet.getRange(2, 1, dataSheet.getLastRow() - 1, lastCol).getValues();
    const toArchive = [];
    const toKeep = [];

    allValues.forEach(row => {
      const dt = parseSheetDate_(row[0]);
      const rowYear = dt ? Number(Utilities.formatDate(dt, TIMEZONE, 'yyyy')) : NaN;
      if (dt && rowYear === y) toArchive.push(row);
      else toKeep.push(row);
    });

    if (toArchive.length === 0) {
      return { ok: true, movedCount: 0, message: `ไม่พบข้อมูลปี พ.ศ. ${y + 543} (${y})` };
    }

    const archiveName = 'archive_' + y;
    const archiveSheet = ensureSheetWithHeaders_(ss, archiveName, DATA_CHECK_HEADERS);
    archiveSheet.getRange(archiveSheet.getLastRow() + 1, 1, toArchive.length, lastCol).setValues(toArchive);

    // เขียนข้อมูลที่เหลือกลับอย่างปลอดภัย
    dataSheet.getRange(2, 1, allValues.length, lastCol).clearContent();
    if (toKeep.length > 0) {
      dataSheet.getRange(2, 1, toKeep.length, lastCol).setValues(toKeep);
    }

    logAudit_('MAINTENANCE', 'ARCHIVE_YEAR', archiveName, `ย้ายข้อมูล ${toArchive.length} แถว`);
    return {
      ok: true,
      movedCount: toArchive.length,
      archiveSheet: archiveName,
      remainingRows: toKeep.length,
      message: `ย้ายข้อมูลปี พ.ศ. ${y + 543} จำนวน ${toArchive.length} แถว ไปยังชีต ${archiveName} เรียบร้อยแล้ว`
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * สแกนไฟล์ภาพใน Google Drive ที่ไม่มีการอ้างอิงใน data_check และ leave_requests (อ่านอย่างเดียว ไม่ลบอัตโนมัติ)
 */
function scanOrphanDriveFiles(pin) {
  assertAdminPin_(pin);
  const folder = DriveApp.getFolderById(getDriveFolderId_());
  const usedIds = {};

  const extractId = (url) => {
    const s = String(url || '');
    const m = s.match(/[?&]id=([a-zA-Z0-9_-]+)/) || s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    return m ? m[1] : '';
  };

  readAllAttendanceRows_().forEach(r => {
    const id = extractId(r.imageUrl);
    if (id) usedIds[id] = true;
  });
  readAllLeaveRows_().forEach(l => {
    const id = extractId(l.docUrl);
    if (id) usedIds[id] = true;
  });
  // ตรวจลิงก์รูปในชีต archive_YYYY เพื่อไม่ให้แจ้งไฟล์ที่เก็บถาวรแล้วเป็นไฟล์กำพร้า
  const ss = getSpreadsheet_();
  ss.getSheets().forEach(sh => {
    if (!/^archive_\d{4}$/.test(sh.getName()) || sh.getLastRow() < 2) return;
    const cols = Math.min(7, sh.getLastColumn());
    if (cols < 7) return;
    sh.getRange(2, 7, sh.getLastRow() - 1, 1).getValues().forEach(row => {
      const id = extractId(row[0]);
      if (id) usedIds[id] = true;
    });
  });

  const files = folder.getFiles();
  let totalFiles = 0;
  let totalBytes = 0;
  const orphans = [];

  while (files.hasNext()) {
    const f = files.next();
    totalFiles++;
    const size = f.getSize();
    totalBytes += size;
    if (!usedIds[f.getId()] && orphans.length < 100) {
      orphans.push({
        id: f.getId(),
        name: f.getName(),
        sizeKB: Math.round(size / 1024),
        created: Utilities.formatDate(f.getDateCreated(), TIMEZONE, 'yyyy-MM-dd HH:mm'),
        url: f.getUrl()
      });
    }
  }

  return {
    totalFiles: totalFiles,
    totalMB: (totalBytes / (1024 * 1024)).toFixed(2),
    orphanCount: orphans.length,
    orphans: orphans
  };
}

// =========================================================================
// ส่วนที่ 10: ฟังก์ชันช่วยเหลือ (Helper Utilities)
// =========================================================================

function formatThaiDate_(dateObj) {
  const day = dateObj.getDate();
  const month = THAI_MONTHS[dateObj.getMonth()];
  const year = dateObj.getFullYear() + 543;
  return `${day} ${month} ${year}`;
}

function formatThaiDateShort_(dateObj) {
  const day = dateObj.getDate();
  const shortMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const year2 = String(dateObj.getFullYear() + 543).slice(-2);
  return `${day} ${shortMonths[dateObj.getMonth()]} ${year2}`;
}

function formatThaiDateFromIso_(isoStr) {
  const parts = String(isoStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return String(isoStr || '-');
  return `${parts[2]} ${THAI_MONTHS[parts[1] - 1]} ${parts[0] + 543}`;
}

function escapeHtmlGas_(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
