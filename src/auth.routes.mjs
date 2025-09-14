import express from "express";
import { Router } from "express";
import cors from "cors";
import { getPool, sql } from "../db.mjs";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { transporter } from "../mailer.mjs";

export const authRouter = Router();
authRouter.use(cors());
authRouter.use(express.urlencoded({ extended: true }));

// Register
authRouter.post("/register", async (req, res) => {
  try {
    const {
      firstname,
      lastname,
      contactNumber,
      email,
      password,
      confirmPassword,
      region,
      province,
      city,
      barangay,
      street,
      zip
    } = req.body;

    // Validate required fields
    if (
      !firstname ||
      !lastname ||
      !password ||
      !confirmPassword ||
      !region ||
      !province ||
      !city ||
      !barangay ||
      !street ||
      !zip
    ) {
      return res.status(400).json({ success: false, error: "VALIDATION" });
    }

    // Password check
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, error: "PASSWORD_MISMATCH" });
    }

    const pool = await getPool();

    // Check email if provided
    if (email) {
      const existing = await pool
        .request()
        .input("email", sql.NVarChar, email)
        .query("SELECT id FROM dbo.Users WHERE email = @email");

      if (existing.recordset.length) {
        return res.status(409).json({ success: false, error: "EMAIL_EXISTS" });
      }
    }

    // Hash password
    const hash = await bcrypt.hash(password, 12);

    // Insert into DB
    await pool
      .request()
      .input("firstname", sql.NVarChar, firstname)
      .input("lastname", sql.NVarChar, lastname)
      .input("email", sql.NVarChar, email || null) // optional
      .input("hash", sql.NVarChar, hash)
      .input("contactNumber", sql.NVarChar, contactNumber || null) // optional
      .input("region", sql.NVarChar, region)
      .input("province", sql.NVarChar, province)
      .input("city", sql.NVarChar, city)
      .input("barangay", sql.NVarChar, barangay)
      .input("street", sql.NVarChar, street)
      .input("zip", sql.NVarChar, zip)
      .query(`
        INSERT INTO dbo.Users 
        (firstname, lastname, email, passwordHash, contactNumber, region, province, city, barangay, street, zip)
        VALUES 
        (@firstname, @lastname, @email, @hash, @contactNumber, @region, @province, @city, @barangay, @street, @zip)
      `);
    return res.json({ success: true });
  } catch (err) {
    console.error("Registration error:", err);
    return res.json({ success: false, error: "SERVER_ERROR" });
  }
});

// Login
authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.json({ success: false, error: "MISSING_FIELDS" });
  try {
    const pool = await getPool();
    const result = await pool.request().input("email", sql.NVarChar, email)
      .query("SELECT id, passwordHash FROM dbo.Users WHERE email = @email");
    if (!result.recordset.length) return res.json({ success: false, error: "INVALID_CREDENTIALS" });

    const user = result.recordset[0];
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      return res.json({ success: false, error: "INVALID_CREDENTIALS" });
    }
    req.session.userId = user.id;
    return res.json({ success: true });
  } catch (err) {
    console.error("Login error:", err);
    return res.json({ success: false, error: "SERVER_ERROR" });
  }
});

// Forgot
authRouter.post("/forgot", async (req, res) => {
  const { email } = req.body;
  if (!email) return res.json({ success: false, error: "EMAIL_REQUIRED" });
  try {
    const token = crypto.randomBytes(32).toString("hex");
    const expire = new Date(Date.now() + 3600 * 1000);
    const pool = await getPool();
    await pool.request()
      .input("email", sql.NVarChar, email)
      .input("token", sql.NVarChar, token)
      .input("expire", sql.DateTime2, expire)
      .query(`
        UPDATE dbo.Users
        SET resetToken = @token, resetExpire = @expire
        WHERE email = @email
      `);
    const link = `${process.env.APP_BASE_URL}/reset.html?token=${encodeURIComponent(token)}`;
    await transporter.sendMail({
      to: email,
      subject: "Bridgestone App Password Reset",
      html: `
      
  
         <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" 
      style="max-width:500px; width:100%; margin:20px auto; border:2px solid #ddd; border-radius:8px; background:#ffffff;">
      <tr>  
        <td style="padding:30px; font-family:Arial, sans-serif; text-align:center;">
            <a href="https://i.imghippo.com/files/ZZQ5837hm.png" target="_blank" rel="noopener"><img src="https://i.imghippo.com/files/ZZQ5837hm.png" alt="Uploaded image on Imghippo" width="170"></a>
             <hr style="border:0; border-top:1px solid #ddd; margin:20px 0;" />
          <h3 style="font-size:15px; color:#333; margin-bottom:20px;">
            A request has been received to change the password for your Bridgestone App account.
          </h3>
            <p><a href="${link}" style="
            display: inline-block;
            padding: 12px;
            background-color: #D32F2F;
            color: #ffffff;
            font-size: 1rem;
            border-radius: 4px;
            text-decoration: none;
            text-align: center;
          ">Reset Password</a></p>
             </td>
      </tr>
    </table>`
    });
    return res.json({ success: true });
  } catch (err) {
    console.error("Forgot password error:", err);
    return res.json({ success: false, error: "SERVER_ERROR" });
  }
});

// Reset
authRouter.post("/reset", async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) return res.json({ success: false, error: "INVALID_REQUEST" });
  try {
    const pool = await getPool();
    const result = await pool.request().input("token", sql.NVarChar, token)
      .query("SELECT id, resetExpire FROM dbo.Users WHERE resetToken = @token");
    if (!result.recordset.length) return res.json({ success: false, error: "INVALID_TOKEN" });
    const { id, resetExpire } = result.recordset[0];
    if (new Date(resetExpire) < new Date()) return res.json({ success: false, error: "EXPIRED_TOKEN" });

    const hash = await bcrypt.hash(password, 12);
    await pool.request()
      .input("id", sql.Int, id)
      .input("hash", sql.NVarChar, hash)
      .query(`
        UPDATE dbo.Users
        SET passwordHash = @hash, resetToken = NULL, resetExpire = NULL
        WHERE id = @id
      `);
    return res.json({ success: true });
  } catch (err) {
    console.error("Password reset error:", err);
    return res.json({ success: false, error: "SERVER_ERROR" });
  }
});

// Logout
authRouter.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/"); // Works for both form and AJAX logout
  });
});