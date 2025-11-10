const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const { body, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const path = require('path');
const connectDB = require('./config/db');

// Load env
dotenv.config();
connectDB();

const app = express();

// ---------- Middlewares ----------
app.use(express.json());

// CORS
const allowedOrigins = [
  'https://codeforgewebacademy.com',
  'https://www.codeforgewebacademy.com',
  'http://localhost:3000'
];
app.use(cors({
  origin: (origin, cb) => (!origin || allowedOrigins.includes(origin)) ? cb(null, true) : cb(new Error('CORS')),
  credentials: true,
}));

// Rate limit (5 requests per 15 min)
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { success: false, message: 'Too many attempts, try again later.' }
});
app.use('/api/contact', contactLimiter);

// ---------- MongoDB Schema ----------
const contactSchema = new mongoose.Schema({
  name: String,
  email: String,
  message: String,
  date: { type: Date, default: Date.now },
});
const Contact = mongoose.model('Contact', contactSchema);

// ---------- POST /api/contact ----------
app.post('/api/contact',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').trim().isEmail().withMessage('Valid email required'),
    body('message').trim().notEmpty().withMessage('Message is required')
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    try {
      const { name, email, message } = req.body;

      // Save to MongoDB
      const newEntry = new Contact({ name, email, message });
      await newEntry.save();

      // Setup Nodemailer
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      });

      // 1. Admin Email
      await transporter.sendMail({
        from: `"CodeForge Web Academy" <${process.env.EMAIL_USER}>`,
        to: process.env.EMAIL_USER,
        subject: `New Contact Message from ${name}`,
        html: `
          <div style="font-family:'Segoe UI',sans-serif;background:#f9fafb;padding:20px;border-radius:12px;">
            <h2 style="color:#0891b2;">New Message Received</h2>
            <p><strong>Name:</strong> ${name}</p>
            <p><strong>Email:</strong> ${email}</p>
            <p><strong>Message:</strong></p>
            <blockquote style="background:#e0f2fe;padding:10px 15px;border-radius:8px;border-left:4px solid #0891b2;">
              ${message}
            </blockquote>
            <p style="font-size:13px;color:#64748b;">Sent from CodeForge Contact Form</p>
          </div>
        `,
      });

      // 2. User Confirmation Email
      const googleFormLink = 'https://forms.gle/YOUR_REAL_FORM_IDhttps://docs.google.com/forms/d/e/1FAIpQLSeYosszbxmi7JLOXlQu3-orgYiryCXo0KEpwowte3jsCmXSpA/viewform'; // REPLACE THIS

      await transporter.sendMail({
        from: `"CodeForge Web Academy" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'Thanks for contacting CodeForge Web Academy!',
        html: `
          <div style="font-family:'Poppins',Arial,sans-serif;background:linear-gradient(145deg,#0f172a,#1e293b);color:#e2e8f0;padding:35px;border-radius:16px;max-width:600px;margin:auto;box-shadow:0 8px 20px rgba(0,0,0,0.2)">
            <h1 style="color:#22d3ee;text-align:center;margin-bottom:5px;">CodeForge Web Academy</h1>
            <p style="text-align:center;font-size:15px;color:#94a3b8;margin-top:0;">Empowering your coding journey</p>
            <hr style="border:0.2px solid #334155;margin:20px 0;">
            <p style="font-size:17px;">Hi <b>${name}</b>,</p>
            <p style="line-height:1.6;font-size:16px;">
              Thank you for contacting <b>CodeForge Web Academy</b>!  
              We’ve received your message and will reply within <b>24 hours</b>.
            </p>
            <div style="text-align:center;margin:25px 0;">
              <img src="cid:codeforgebanner" alt="CodeForge Banner" style="width:100%;border-radius:12px;">
            </div>
            <p style="font-size:16px;margin-top:10px;">
              Want to join the next batch? Fill the interest form:
            </p>
            <div style="text-align:center;margin:20px 0;">
              <a href="${googleFormLink}" target="_blank"
                 style="background:#22d3ee;color:#0f172a;padding:14px 26px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;display:inline-block;">
                Fill the Course Interest Form
              </a>
            </div>
            <p style="font-size:15px;color:#cbd5e1;">
              Any more questions? Just reply to this email.
            </p>
            <p style="font-size:14px;color:#94a3b8;">
              Contact: <a href="mailto:codeforgewebacademy@gmail.com" style="color:#22d3ee;text-decoration:none;">codeforgewebacademy@gmail.com</a>
            </p>
            <hr style="border:0.2px solid #334155;margin:25px 0;">
            <p style="text-align:center;font-size:13px;color:#64748b;">
              © 2025 CodeForge Web Academy — All Rights Reserved.
            </p>
          </div>
        `,
        attachments: [
          {
            filename: 'CodeForgeOfficial.jpg',
            path: path.join(__dirname, 'assets', 'CodeForgeOfficial.jpg'),
            cid: 'codeforgebanner',
          },
        ],
      });

      res.status(200).json({ success: true, message: 'Message saved & emails sent!' });
    } catch (err) {
      console.error('Contact form error:', err);
      res.status(500).json({ success: false, message: 'Server error – could not send.' });
    }
  }
);

// ---------- Global Error Handler ----------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ---------- Start Server ----------
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));