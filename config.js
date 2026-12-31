// ============================================================================
// config.js — การตั้งค่ากลางสำหรับเชื่อมต่อ Google Apps Script Web App API
// ระบบลงเวลาปฏิบัติงานออนไลน์ • หน่วยกู้ชีพ อบต.พลับพลาไชย
// ============================================================================
// หากมีการเปลี่ยน URL ของ Google Apps Script ในอนาคต ให้แก้เฉพาะบรรทัด GAS_API_URL ด้านล่าง
window.EMS_CONFIG = {
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxXgi0DDKLZsIVfdob8wvNMOCfF8RQpsHRiCP0ToK3m-89rAEejKuvQjnp2ML4uzYVa/exec'
};

/**
 * ตัวกลางเรียกใช้งานฟังก์ชันฝั่ง Google Apps Script (Code.gs)
 * - ใช้ POST แบบ text/plain;charset=utf-8 เพื่อหลีกเลี่ยง CORS Preflight (OPTIONS) ของ GAS
 * - รองรับการทำงานอัตโนมัติทั้งบน GitHub Pages (fetch) และเมื่อรันใน GAS (google.script.run)
 */
window.callGasApi = async function callGasApi(fnName, ...args) {
  if (typeof google !== 'undefined' && google.script && google.script.run) {
    return new Promise((resolve, reject) => {
      google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[fnName](...args);
    });
  }

  const apiUrl = String((window.EMS_CONFIG && window.EMS_CONFIG.GAS_API_URL) || '').trim();
  if (!apiUrl) {
    throw new Error('ยังไม่ได้กำหนด GAS_API_URL ในไฟล์ config.js');
  }

  let response;
  try {
    response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: fnName, args: args }),
      redirect: 'follow'
    });
  } catch (netErr) {
    throw new Error('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ Google Apps Script ได้ (ตรวจสอบอินเทอร์เน็ตหรือสิทธิ์ Web App: Anyone)');
  }

  const rawText = await response.text();
  let json;
  try {
    json = JSON.parse(rawText);
  } catch (parseErr) {
    if (rawText && /<!doctype|<html/i.test(rawText)) {
      throw new Error('เซิร์ฟเวอร์ส่งหน้าเว็บ HTML กลับมาแทน JSON — กรุณาตรวจสอบว่า Deploy Web App ตั้งค่า "Who has access: Anyone" และอัปเดต Code.gs เป็น New version แล้ว');
    }
    throw new Error('รูปแบบข้อมูลตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง (HTTP ' + response.status + ')');
  }

  if (!json || json.ok === false) {
    throw new Error((json && json.error) ? json.error : 'คำสั่ง ' + fnName + ' ทำงานไม่สำเร็จ');
  }

  return json.data;
};
