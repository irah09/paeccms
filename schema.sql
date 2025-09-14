-- Drop existing table if needed
-- DROP TABLE dbo.Users;

CREATE TABLE dbo.Users (
  id INT IDENTITY(1,1) PRIMARY KEY,

  -- Basic info
  firstname NVARCHAR(100) NOT NULL,
  lastname NVARCHAR(100) NOT NULL,
  email NVARCHAR(255) NULL,
  contactNumber NVARCHAR(50) NULL,

  -- Authentication
  passwordHash NVARCHAR(255) NOT NULL,

  -- Address fields (structured)
  region NVARCHAR(255) NULL,
  province NVARCHAR(255) NULL,
  city NVARCHAR(255) NULL,
  barangay NVARCHAR(255) NULL,
  street NVARCHAR(255) NULL,
  zip NVARCHAR(50) NULL,

  -- Verification fields
  isVerified BIT DEFAULT 0,
  verificationType NVARCHAR(10) NULL CHECK (verificationType IN ('email', 'phone')),
  emailToken NVARCHAR(255) NULL,
  otpCode NVARCHAR(10) NULL,
  otpExpiresAt DATETIME2 NULL,

  -- Password reset
  resetToken NVARCHAR(128) NULL,
  resetExpire DATETIME2 NULL,

  -- Metadata
  created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
  updated_at DATETIME2 NULL
);

-- Create indexes
CREATE UNIQUE INDEX IX_Users_Email ON dbo.Users(email)
WHERE email IS NOT NULL;

CREATE UNIQUE INDEX IX_Users_ContactNumber ON dbo.Users(contactNumber)
WHERE contactNumber IS NOT NULL;
