import { db } from '@/lib/db';
import { formatNaira } from '@/lib/money';
import nodemailer from 'nodemailer';

const MAX_RETRIES = 2;

interface OrderNotificationParams {
  sellerEmail: string;
  sellerName: string;
  productName: string;
  amountKobo: number;
  buyerEmail?: string;
  orderId: string;
}

interface BuyerReceiptParams {
  buyerEmail: string;
  productName: string;
  amountKobo: number;
  orderId: string;
}

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !port || !user || !pass) {
    return null;
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host,
      port: parseInt(port, 10),
      secure: parseInt(port, 10) === 465,
      auth: {
        user,
        pass,
      },
    });
  }

  return transporter;
}

// ── Shared param types ──────────────────────────────────

interface WelcomeParams {
  email: string;
  name: string;
}

interface PasswordChangedParams {
  email: string;
  name: string;
}

interface OnboardingCompleteParams {
  email: string;
  name: string;
  businessName: string;
  productUrl: string;
}

interface ProductPublishedParams {
  email: string;
  name: string;
  productName: string;
  productUrl: string;
}

interface PaymentFailedSellerParams {
  sellerEmail: string;
  sellerName: string;
  productName: string;
  amountKobo: number;
  buyerEmail?: string;
  reason: string;
}

interface PaymentFailedBuyerParams {
  buyerEmail: string;
  productName: string;
  amountKobo: number;
}

// ── New transactional emails ────────────────────────────

export async function sendWelcomeEmail(params: WelcomeParams): Promise<void> {
  const html = buildWelcomeEmail(params);
  await sendEmail({ to: params.email, subject: 'Welcome to SellSnap!', html });
}

export async function sendPasswordChangedEmail(params: PasswordChangedParams): Promise<void> {
  const html = buildPasswordChangedEmail(params);
  await sendEmail({ to: params.email, subject: 'Your SellSnap password has been changed', html });
}

export async function sendOnboardingCompleteEmail(params: OnboardingCompleteParams): Promise<void> {
  const html = buildOnboardingCompleteEmail(params);
  await sendEmail({ to: params.email, subject: 'You\'re all set on SellSnap!', html });
}

export async function sendProductPublishedEmail(params: ProductPublishedParams): Promise<void> {
  const html = buildProductPublishedEmail(params);
  await sendEmail({ to: params.email, subject: `Your product "${params.productName}" is live!`, html });
}

export async function sendPaymentFailedSeller(params: PaymentFailedSellerParams): Promise<void> {
  const html = buildPaymentFailedSellerEmail(params);
  await sendEmail({
    to: params.sellerEmail,
    subject: `Payment failed for ${params.productName}`,
    html,
  });
}

export async function sendPaymentFailedBuyer(params: PaymentFailedBuyerParams): Promise<void> {
  const html = buildPaymentFailedBuyerEmail(params);
  await sendEmail({
    to: params.buyerEmail,
    subject: `Payment not completed — ${params.productName}`,
    html,
  });
}

// ── Public API ──────────────────────────────────────────

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
}

/**
 * Sends a transactional email using Nodemailer (SMTP).
 * Safe for development: logs to the console if the SMTP variables are not configured.
 */
export async function sendEmail({ to, subject, html }: SendEmailParams): Promise<boolean> {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const fromEmail = process.env.SMTP_FROM_EMAIL || 'noreply@sellsnap.local';

  // Mock/Local Log Fallback when SMTP is not configured
  if (!host || !port || !user || !pass) {
    console.log(`
📧 [EMAIL MOCK SENT (Nodemailer)]
To:      ${to}
From:    ${fromEmail}
Subject: ${subject}
Body:    ${html.replace(/<[^>]*>/g, '').trim().substring(0, 250)}...
──────────────────────────────────────────────────
    `);
    return true;
  }

  try {
    const transporter = getTransporter();
    if (!transporter) {
      console.error('[email] Transporter initialization failed (SMTP settings missing)');
      return false;
    }

    await transporter.sendMail({
      from: fromEmail,
      to,
      subject,
      html,
    });

    return true;
  } catch (err) {
    console.error('[email] Failed to send email via SMTP:', err);
    return false;
  }
}

export async function sendOrderNotification(params: OrderNotificationParams): Promise<void> {
  const { sellerEmail, sellerName, productName, amountKobo, buyerEmail, orderId } = params;

  const html = buildOrderEmail({ sellerName, productName, amountKobo, buyerEmail, orderId });

  await sendEmail({
    to: sellerEmail,
    subject: `🎉 SellSnap: New sale for ${productName}!`,
    html,
  });
}

export async function sendBuyerReceipt(params: BuyerReceiptParams): Promise<void> {
  const html = buildReceiptEmail(params);
  const text = buildReceiptEmailPlain(params);

  await sendWithRetry({
    to: params.buyerEmail,
    subject: `Payment confirmed — ${params.productName}`,
    html,
    text,
    orderId: params.orderId,
  });
}

// ── Send helper with retry ──────────────────────────────

interface SendParams {
  to: string;
  subject: string;
  html: string;
  text: string;
  orderId?: string;
}

async function sendWithRetry({ to, subject, html, text, orderId }: SendParams): Promise<boolean> {
  const from = process.env.SMTP_FROM_EMAIL || 'noreply@sellsnap.local';
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  // Mock/Local Log Fallback when SMTP is not configured
  if (!host || !port || !user || !pass) {
    console.log(`
📧 [EMAIL MOCK SENT (Receipt - Nodemailer)]
To:      ${to}
From:    ${from}
Subject: ${subject}
Body:    ${html.replace(/<[^>]*>/g, '').trim().substring(0, 250)}...
──────────────────────────────────────────────────
    `);
    await logEmail(to, subject, 'sent', orderId);
    return true;
  }

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const transporter = getTransporter();
      if (!transporter) {
        throw new Error('Transporter not configured');
      }

      await transporter.sendMail({
        from,
        to,
        subject,
        html,
        text,
      });

      await logEmail(to, subject, 'sent', orderId);
      return true;
    } catch (err) {
      console.error(`[email] Attempt ${attempt + 1}/${MAX_RETRIES + 1} error:`, err);
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, Math.pow(2, attempt) * 1000));
      }
    }
  }

  await logEmail(to, subject, 'failed', orderId);
  return false;
}

async function logEmail(recipient: string, subject: string, event: string, orderId?: string) {
  try {
    await db.emailLog.create({ data: { recipient, subject, event, orderId } });
  } catch (err) {
    console.error('[email] Failed to log email:', err);
  }
}

// ── Seller order notification templates ─────────────────

function buildOrderEmail(params: Omit<OrderNotificationParams, 'sellerEmail'>): string {
  const { sellerName, productName, amountKobo, buyerEmail, orderId } = params;
  const dashboardUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/dashboard/orders/${orderId}`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>New order — ${productName}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#5b5ef4;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  table{width:100%;border-collapse:collapse;margin:20px 0}
  td{padding:10px 0;border-bottom:1px solid #eee}
  td:first-child{color:#666}
  td:last-child{font-weight:600;text-align:right}
  .btn{display:inline-block;background:#5b5ef4;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:8px 0}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}.btn{display:block;text-align:center}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>You made a sale!</h1>
    <p>Hi ${sanitise(sellerName)},<br>Someone just paid for <strong>${sanitise(productName)}</strong>.</p>
    <table>
      <tr><td>Product</td><td>${sanitise(productName)}</td></tr>
      <tr><td>Amount</td><td style="color:#22c55e">${formatNaira(amountKobo)}</td></tr>
      ${buyerEmail ? `<tr><td>Buyer</td><td style="font-weight:400">${sanitise(buyerEmail)}</td></tr>` : ''}
    </table>
    <a class="btn" href="${dashboardUrl}">View Order</a>
    <p class="footer">This is an automated notification from SellSnap.</p>
  </div>
</div>
</body>
</html>`;
}

function buildOrderEmailPlain(params: Omit<OrderNotificationParams, 'sellerEmail'>): string {
  const { sellerName, productName, amountKobo, buyerEmail } = params;

  let text = `You made a sale!\n\nHi ${sellerName},\nSomeone just paid for ${productName}.\n\nProduct: ${productName}\nAmount: ${formatNaira(amountKobo)}\n`;
  if (buyerEmail) text += `Buyer: ${buyerEmail}\n`;
  const dashboardUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/dashboard/orders/`;
  text += `\nView order: ${dashboardUrl}\n\nThis is an automated notification from SellSnap.`;
  return text;
}

// ── Buyer receipt templates ─────────────────────────────

function buildReceiptEmail(params: BuyerReceiptParams): string {
  const { productName, amountKobo, orderId } = params;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Receipt — ${productName}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#22c55e;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  table{width:100%;border-collapse:collapse;margin:20px 0}
  td{padding:10px 0;border-bottom:1px solid #eee}
  td:first-child{color:#666}
  td:last-child{font-weight:600;text-align:right}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>Payment confirmed</h1>
    <p>Hi there,<br>Your payment for <strong>${sanitise(productName)}</strong> was successful.</p>
    <table>
      <tr><td>Product</td><td>${sanitise(productName)}</td></tr>
      <tr><td>Amount paid</td><td style="color:#22c55e">${formatNaira(amountKobo)}</td></tr>
      <tr><td>Order ref</td><td style="font-weight:400;font-family:monospace;font-size:13px">${sanitise(orderId)}</td></tr>
    </table>
    <p style="color:#666;font-size:13px">The seller will contact you shortly regarding your order.</p>
    <p class="footer">This is an automated receipt from SellSnap.</p>
  </div>
</div>
</body>
</html>`;
}

function buildReceiptEmailPlain(params: BuyerReceiptParams): string {
  const { productName, amountKobo, orderId } = params;

  return `Payment confirmed — ${productName}\n\nHi there,\nYour payment for ${productName} was successful.\n\nProduct: ${productName}\nAmount: ${formatNaira(amountKobo)}\nOrder ref: ${orderId}\n\nThe seller will contact you shortly.\n\nThis is an automated receipt from SellSnap.`;
}

// ── Welcome / signup template ───────────────────────────

function buildWelcomeEmail(params: WelcomeParams): string {
  const { name } = params;
  const dashboardUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/dashboard`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Welcome to SellSnap</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#5b5ef4;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  .btn{display:inline-block;background:#5b5ef4;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  ul{color:#333;line-height:1.8;padding-left:20px}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}.btn{display:block;text-align:center}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>Welcome to SellSnap!</h1>
    <p>Hi ${sanitise(name)},</p>
    <p>Your account is ready. You can now create products and start selling with just a link.</p>
    <p>Here's what to do next:</p>
    <ul>
      <li>Create your first product (name, price, photo)</li>
      <li>Share the link on WhatsApp, Instagram, or anywhere</li>
      <li>Get paid instantly when a buyer checks out</li>
    </ul>
    <a class="btn" href="${dashboardUrl}">Go to Dashboard</a>
    <p class="footer">This is an automated message from SellSnap.</p>
  </div>
</div>
</body>
</html>`;
}

// ── Password changed template ───────────────────────────

function buildPasswordChangedEmail(params: PasswordChangedParams): string {
  const { name } = params;
  const loginUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/login`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Password changed</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#5b5ef4;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  .btn{display:inline-block;background:#5b5ef4;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}.btn{display:block;text-align:center}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>Password changed</h1>
    <p>Hi ${sanitise(name)},</p>
    <p>Your SellSnap password was successfully changed.</p>
    <p>If you made this change, no further action is needed. If you didn't, please reset your password immediately.</p>
    <a class="btn" href="${loginUrl}">Log in</a>
    <p class="footer">This is an automated message from SellSnap.</p>
  </div>
</div>
</body>
</html>`;
}

// ── Onboarding complete template ────────────────────────

function buildOnboardingCompleteEmail(params: OnboardingCompleteParams): string {
  const { name, businessName, productUrl } = params;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>You're all set</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#22c55e;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  .btn{display:inline-block;background:#5b5ef4;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}.btn{display:block;text-align:center}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>You're all set!</h1>
    <p>Hi ${sanitise(name)},</p>
    <p>Your SellSnap account is fully set up and ready to go.</p>
    ${sanitise(businessName) ? `<p><strong>${sanitise(businessName)}</strong> can now start accepting payments.</p>` : ''}
    <p>Share your product link to start selling:</p>
    <a class="btn" href="${productUrl}">View your product page</a>
    <p style="color:#999;font-size:13px;word-break:break-all">${productUrl}</p>
    <p class="footer">This is an automated message from SellSnap.</p>
  </div>
</div>
</body>
</html>`;
}

// ── Product published template ──────────────────────────

function buildProductPublishedEmail(params: ProductPublishedParams): string {
  const { name, productName, productUrl } = params;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Product live — ${productName}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#5b5ef4;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  .btn{display:inline-block;background:#5b5ef4;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}.btn{display:block;text-align:center}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>Your product is live!</h1>
    <p>Hi ${sanitise(name)},</p>
    <p><strong>${sanitise(productName)}</strong> is now published and ready to sell.</p>
    <p>Share this link on WhatsApp, Instagram, or anywhere your customers are:</p>
    <a class="btn" href="${productUrl}">Share product link</a>
    <p style="color:#999;font-size:13px;word-break:break-all">${productUrl}</p>
    <p class="footer">This is an automated message from SellSnap.</p>
  </div>
</div>
</body>
</html>`;
}

// ── Payment failed (seller) template ─────────────────────

function buildPaymentFailedSellerEmail(params: PaymentFailedSellerParams): string {
  const { sellerName, productName, amountKobo, reason } = params;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Payment failed — ${productName}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#ef4444;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  table{width:100%;border-collapse:collapse;margin:20px 0}
  td{padding:10px 0;border-bottom:1px solid #eee}
  td:first-child{color:#666}
  td:last-child{font-weight:600;text-align:right}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>Payment failed</h1>
    <p>Hi ${sanitise(sellerName)},</p>
    <p>A payment attempt for <strong>${sanitise(productName)}</strong> did not go through.</p>
    <table>
      <tr><td>Product</td><td>${sanitise(productName)}</td></tr>
      <tr><td>Amount</td><td>${formatNaira(amountKobo)}</td></tr>
      <tr><td>Reason</td><td style="color:#ef4444;font-weight:400">${sanitise(reason)}</td></tr>
    </table>
    <p style="color:#666;font-size:13px">The buyer may try again. No action is needed from you.</p>
    <p class="footer">This is an automated notification from SellSnap.</p>
  </div>
</div>
</body>
</html>`;
}

// ── Payment failed (buyer) template ──────────────────────

function buildPaymentFailedBuyerEmail(params: PaymentFailedBuyerParams): string {
  const { productName, amountKobo } = params;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Payment not completed</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#ef4444;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  table{width:100%;border-collapse:collapse;margin:20px 0}
  td{padding:10px 0;border-bottom:1px solid #eee}
  td:first-child{color:#666}
  td:last-child{font-weight:600;text-align:right}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>Payment not completed</h1>
    <p>Hi there,</p>
    <p>Your payment for <strong>${sanitise(productName)}</strong> was not completed.</p>
    <table>
      <tr><td>Product</td><td>${sanitise(productName)}</td></tr>
      <tr><td>Amount</td><td>${formatNaira(amountKobo)}</td></tr>
    </table>
    <p style="color:#666;font-size:13px">No charges were made. You can try again using the same product link.</p>
    <p class="footer">This is an automated message from SellSnap.</p>
  </div>
</div>
</body>
</html>`;
}

// ── Helpers ─────────────────────────────────────────────

function sanitise(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
