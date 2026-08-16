const { query } = require('../config/db');

class BillingService {
  static async calculateDiscount(patientId, doctorId, hospitalId) {
    const patient = await query('SELECT visit_count FROM patients WHERE id = $1', [patientId]);
    const visitCount = patient.rows[0]?.visit_count || 0;

    const rules = await query(
      `SELECT visit_threshold, discount_percent FROM loyalty_rules
       WHERE hospital_id = $1 AND (doctor_id = $2 OR doctor_id IS NULL) AND is_active = true
       ORDER BY visit_threshold DESC`,
      [hospitalId, doctorId]
    );

    let discountPercent = 0;
    for (const rule of rules.rows) {
      if (visitCount >= rule.visit_threshold) {
        discountPercent = parseFloat(rule.discount_percent);
        break;
      }
    }
    return { visitCount, discountPercent };
  }

  static async createInvoice({ hospitalId, appointmentId, patientId, doctorId, subtotal }) {
    const { discountPercent } = await this.calculateDiscount(patientId, doctorId, hospitalId);
    const discountAmount = (subtotal * discountPercent) / 100;
    const totalAmount = subtotal - discountAmount;
    const invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;

    const result = await query(
      `INSERT INTO invoices (hospital_id, appointment_id, patient_id, doctor_id,
        invoice_number, subtotal, discount_amount, discount_percent, total_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [hospitalId, appointmentId, patientId, doctorId, invoiceNumber, subtotal, discountAmount, discountPercent, totalAmount]
    );
    return result.rows[0];
  }

  static async createInvoiceAtAmount({ hospitalId, appointmentId, patientId, doctorId, amount }) {
    const totalAmount = parseFloat(amount);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      throw Object.assign(new Error('Invalid amount for invoice'), { status: 400 });
    }
    const invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
    const result = await query(
      `INSERT INTO invoices (hospital_id, appointment_id, patient_id, doctor_id,
        invoice_number, subtotal, discount_amount, discount_percent, total_amount)
       VALUES ($1, $2, $3, $4, $5, $6, 0, 0, $6) RETURNING *`,
      [hospitalId, appointmentId, patientId, doctorId, invoiceNumber, totalAmount]
    );
    return result.rows[0];
  }

  static async setCustomInvoiceAmount(invoiceId, amount) {
    const custom = parseFloat(amount);
    if (!Number.isFinite(custom) || custom <= 0) return null;
    const result = await query(
      `UPDATE invoices SET total_amount = $1, subtotal = $1, discount_amount = 0, discount_percent = 0
       WHERE id = $2 AND status IN ('pending', 'partial') RETURNING *`,
      [custom, invoiceId]
    );
    return result.rows[0] || null;
  }

  static async collectPayment({ invoiceId, amount, paymentMethod, collectedBy, transactionId, notes }) {
    const invoice = await query('SELECT * FROM invoices WHERE id = $1', [invoiceId]);
    if (invoice.rows.length === 0) throw Object.assign(new Error('Invoice not found'), { status: 404 });

    const inv = invoice.rows[0];
    if (inv.status === 'paid') {
      throw Object.assign(new Error('Invoice is already paid'), { status: 400 });
    }

    const payAmount = parseFloat(amount);
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      throw Object.assign(new Error('Invalid payment amount'), { status: 400 });
    }

    const paidResult = await query(
      `SELECT COALESCE(SUM(amount), 0) as paid FROM payments WHERE invoice_id = $1`,
      [invoiceId]
    );
    const alreadyPaid = parseFloat(paidResult.rows[0]?.paid || 0);
    const totalDue = parseFloat(inv.total_amount);
    const newTotalPaid = alreadyPaid + payAmount;

    await query(
      `INSERT INTO payments (invoice_id, amount, payment_method, transaction_id, collected_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [invoiceId, payAmount, paymentMethod, transactionId || null, collectedBy]
    );

    const isPaid = newTotalPaid >= totalDue - 0.01;
    if (isPaid) {
      await query(
        `UPDATE invoices SET status = 'paid', total_amount = $1 WHERE id = $2`,
        [Math.max(newTotalPaid, payAmount), invoiceId]
      );
    } else {
      await query(`UPDATE invoices SET status = 'partial' WHERE id = $1`, [invoiceId]);
    }

    return {
      success: true,
      amountReceived: payAmount,
      totalPaid: newTotalPaid,
      amountDue: totalDue,
      remaining: Math.max(0, totalDue - newTotalPaid),
      status: isPaid ? 'paid' : 'partial',
      notes: notes || null,
    };
  }

  static async findPendingInvoice({ hospitalId, doctorId, patientId, appointmentId }) {
    if (appointmentId) {
      const byAppt = await query(
        `SELECT * FROM invoices WHERE appointment_id = $1 AND status IN ('pending', 'partial')`,
        [appointmentId]
      );
      return byAppt.rows[0] || null;
    }

    const result = await query(
      `SELECT * FROM invoices
       WHERE hospital_id = $1 AND doctor_id = $2 AND patient_id = $3
         AND status IN ('pending', 'partial')
       ORDER BY created_at DESC LIMIT 1`,
      [hospitalId, doctorId, patientId]
    );
    return result.rows[0] || null;
  }

  static async getInvoiceForAppointment(appointmentId) {
    if (!appointmentId) return null;
    const result = await query(
      'SELECT * FROM invoices WHERE appointment_id = $1 ORDER BY created_at DESC LIMIT 1',
      [appointmentId]
    );
    return result.rows[0] || null;
  }

  static isFullyPaid(invoice, totalPaid) {
    if (!invoice) return false;
    const due = parseFloat(invoice.total_amount);
    const paid = parseFloat(totalPaid) || 0;
    return paid >= due - 0.01 && paid > 0;
  }

  static async getInvoiceForPatient({ hospitalId, doctorId, patientId, appointmentId }) {
    let invoice = await this.findPendingInvoice({ hospitalId, doctorId, patientId, appointmentId });
    if (!invoice && appointmentId) {
      const any = await query('SELECT * FROM invoices WHERE appointment_id = $1 ORDER BY created_at DESC LIMIT 1', [appointmentId]);
      invoice = any.rows[0] || null;
    }
    return invoice;
  }

  static async createAdHocInvoice({ hospitalId, patientId, doctorId, amount }) {
    const subtotal = parseFloat(amount);
    if (!Number.isFinite(subtotal) || subtotal <= 0) {
      throw Object.assign(new Error('Invalid amount for invoice'), { status: 400 });
    }
    return this.createInvoiceAtAmount({
      hospitalId,
      appointmentId: null,
      patientId,
      doctorId,
      amount: subtotal,
    });
  }
}

module.exports = BillingService;
