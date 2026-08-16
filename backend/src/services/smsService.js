function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function toE164(phone, defaultCountryCode = process.env.SMS_DEFAULT_COUNTRY_CODE || '91') {
  const digits = normalizePhone(phone);
  if (!digits) return null;
  if (digits.length === 10) return `+${defaultCountryCode}${digits}`;
  if (digits.length === 12 && digits.startsWith(defaultCountryCode)) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `+${defaultCountryCode}${digits.slice(1)}`;
  return digits.startsWith('+') ? digits : `+${digits}`;
}

function maskPhone(phone) {
  const digits = normalizePhone(phone);
  if (digits.length < 4) return digits;
  return `******${digits.slice(-4)}`;
}

function buildOtpMessage(otp, purpose) {
  const action = purpose === 'reset_password' ? 'reset your MediCare password' : 'sign in to MediCare';
  return `Your MediCare OTP is ${otp}. Use it to ${action}. Valid for 5 minutes. Do not share this code.`;
}

async function sendViaConsole(phone, message, otp) {
  console.log(`[SMS:console] To ${phone}: ${message}`);
  return { provider: 'console', delivered: false, devOtp: otp };
}

async function sendViaTwilio(phone, message) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    throw Object.assign(
      new Error('Twilio SMS is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in backend/.env'),
      { status: 503 }
    );
  }

  const to = toE164(phone);
  const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      To: to,
      From: fromNumber,
      Body: message,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(
      new Error(data.message || 'Failed to send SMS via Twilio'),
      { status: 502 }
    );
  }

  return { provider: 'twilio', delivered: true, sid: data.sid };
}

async function sendViaMsg91(phone, message, otp) {
  const authKey = process.env.MSG91_AUTH_KEY;
  const senderId = process.env.MSG91_SENDER_ID || 'MEDICR';
  const templateId = process.env.MSG91_TEMPLATE_ID;

  if (!authKey) {
    throw Object.assign(
      new Error('MSG91 SMS is not configured. Set MSG91_AUTH_KEY in backend/.env'),
      { status: 503 }
    );
  }

  const mobile = normalizePhone(phone);
  const mobileWithCountry = mobile.length === 10 ? `91${mobile}` : mobile;

  if (templateId) {
    const response = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: authKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile: mobileWithCountry,
        otp,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.type === 'error') {
      throw Object.assign(
        new Error(data.message || 'Failed to send OTP via MSG91'),
        { status: 502 }
      );
    }
    return { provider: 'msg91', delivered: true };
  }

  const params = new URLSearchParams({
    authkey: authKey,
    mobiles: mobileWithCountry,
    message,
    sender: senderId,
    route: process.env.MSG91_ROUTE || '4',
    country: '91',
  });

  const response = await fetch(`https://control.msg91.com/api/sendhttp.php?${params.toString()}`);
  const text = await response.text();
  if (!response.ok || /error/i.test(text)) {
    throw Object.assign(new Error(text || 'Failed to send SMS via MSG91'), { status: 502 });
  }

  return { provider: 'msg91', delivered: true, response: text };
}

async function sendSms({ phone, otp, purpose }) {
  const provider = (process.env.SMS_PROVIDER || 'console').toLowerCase();
  const message = buildOtpMessage(otp, purpose);
  const maskedPhone = maskPhone(phone);

  let result;
  if (provider === 'twilio') {
    result = await sendViaTwilio(phone, message);
  } else if (provider === 'msg91') {
    result = await sendViaMsg91(phone, message, otp);
  } else {
    result = await sendViaConsole(phone, message, otp);
  }

  return {
    ...result,
    maskedPhone,
    deliveryMode: result.delivered ? 'sms' : 'console',
  };
}

module.exports = {
  sendSms,
  maskPhone,
  toE164,
};
