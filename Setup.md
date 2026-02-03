# Complete Production Setup: EC2 to ELB Migration

This guide covers the complete journey from a single EC2 instance to a production-ready setup with Application Load Balancer.

---

# Part 1: Initial Setup - Single EC2 Instance

## 📋 Prerequisites
- AWS Account with billing enabled
- Domain name (optional, for HTTPS)
- Local machine with terminal access

---

## Step 1: Create VPC and Networking (15 minutes)

### 1.1 Create VPC

**AWS Console → VPC → Create VPC**

```yaml
VPC Settings:
  Name: production-vpc
  IPv4 CIDR: 10.0.0.0/16
  IPv6 CIDR: No IPv6
  Tenancy: Default
```

Click **Create VPC**

### 1.2 Create Subnets

Create **2 public subnets** in different Availability Zones:

**Public Subnet 1:**
```yaml
Name: public-subnet-1a
VPC: production-vpc
Availability Zone: us-east-1a
IPv4 CIDR: 10.0.1.0/24
```

**Public Subnet 2:**
```yaml
Name: public-subnet-1b
VPC: production-vpc
Availability Zone: us-east-1b
IPv4 CIDR: 10.0.2.0/24
```

### 1.3 Create Internet Gateway

**VPC → Internet Gateways → Create internet gateway**

```yaml
Name: production-igw
```

After creation:
- Actions → Attach to VPC → Select `production-vpc`

### 1.4 Create Route Table

**VPC → Route Tables → Create route table**

```yaml
Name: public-route-table
VPC: production-vpc
```

**Configure routes:**
1. Select the route table → Routes tab → Edit routes
2. Add route:
   - Destination: `0.0.0.0/0`
   - Target: `production-igw` (your Internet Gateway)
3. Save changes

**Associate with subnets:**
1. Subnet associations tab → Edit subnet associations
2. Select both `public-subnet-1a` and `public-subnet-1b`
3. Save associations

---

## Step 2: Create RDS Database (10 minutes)

### 2.1 Create DB Subnet Group

**RDS → Subnet groups → Create DB subnet group**

```yaml
Name: production-db-subnet-group
Description: Subnet group for production RDS
VPC: production-vpc
Add subnets:
  - Availability Zone: us-east-1a
    Subnet: public-subnet-1a
  - Availability Zone: us-east-1b
    Subnet: public-subnet-1b
```

### 2.2 Create Security Group for RDS

**EC2 → Security Groups → Create security group**

```yaml
Name: rds-security-group
Description: Security group for RDS PostgreSQL
VPC: production-vpc

Inbound rules:
  Type: PostgreSQL
  Protocol: TCP
  Port: 5432
  Source: Custom (we'll add EC2 security group later)
  Description: Allow PostgreSQL from EC2
```

Click **Create security group**

### 2.3 Create RDS Database Instance

**RDS → Databases → Create database**

```yaml
Engine options:
  Engine type: PostgreSQL
  Version: PostgreSQL 15.x (latest)

Templates:
  Production (or Free tier for testing)

Settings:
  DB instance identifier: production-db
  Master username: postgres
  Master password: [Create strong password - SAVE THIS!]
  Confirm password: [Same password]

Instance configuration:
  DB instance class: 
    - Free tier: db.t3.micro
    - Production: db.t3.small or larger
  
Storage:
  Storage type: General Purpose SSD (gp3)
  Allocated storage: 20 GB
  Enable storage autoscaling: Yes
  Maximum storage: 100 GB

Connectivity:
  VPC: production-vpc
  DB subnet group: production-db-subnet-group
  Public access: No
  VPC security group: Choose existing → rds-security-group
  Availability Zone: No preference

Database authentication:
  Password authentication

Additional configuration:
  Initial database name: appdb
  DB parameter group: default
  Backup retention: 7 days
  Enable encryption: Yes
  Enable automatic backups: Yes
  Backup window: Choose off-peak hours
  
  Monitoring:
    Enable Enhanced monitoring: Yes
    Monitoring role: Create new role
```

Click **Create database**

**⏰ Wait 10-15 minutes for database creation**

**Save these details:**
```
Endpoint: production-db.xxxxxxxxxxxxx.us-east-1.rds.amazonaws.com
Port: 5432
Database: appdb
Username: postgres
Password: [your password]
```

---

## Step 3: Create S3 Bucket (5 minutes)

### 3.1 Create Bucket

**S3 → Create bucket**

```yaml
Bucket name: production-app-images-[your-name]-[random-number]
  Example: production-app-images-john-2024-4567
  
AWS Region: US East (N. Virginia) us-east-1

Object Ownership:
  ACLs disabled (recommended)

Block Public Access settings:
  ⚠️ UNCHECK "Block all public access"
  ✅ Check the acknowledgment box

Bucket Versioning: Enable (recommended)

Default encryption:
  Server-side encryption: Enable
  Encryption type: SSE-S3

Object Lock: Disable
```

Click **Create bucket**

### 3.2 Configure CORS

**Select your bucket → Permissions tab → CORS → Edit**

Paste this configuration:

```json
[
    {
        "AllowedHeaders": ["*"],
        "AllowedMethods": [
            "GET",
            "PUT",
            "POST",
            "DELETE",
            "HEAD"
        ],
        "AllowedOrigins": ["*"],
        "ExposeHeaders": [
            "ETag",
            "x-amz-server-side-encryption",
            "x-amz-request-id"
        ],
        "MaxAgeSeconds": 3000
    }
]
```

Click **Save changes**

### 3.3 Create Bucket Policy

**Permissions tab → Bucket policy → Edit**

Replace `YOUR-BUCKET-NAME` with your actual bucket name:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Sid": "PublicReadGetObject",
            "Effect": "Allow",
            "Principal": "*",
            "Action": "s3:GetObject",
            "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME/*"
        }
    ]
}
```

Click **Save changes**

**Save this:**
```
Bucket name: production-app-images-john-2024-4567
Region: us-east-1
```

---

## Step 4: Create IAM Role for EC2 (5 minutes)

**IAM → Roles → Create role**

```yaml
Trusted entity type: AWS service
Use case: EC2

Permissions:
  Search and select these policies:
  ✅ AmazonS3FullAccess
  ✅ CloudWatchLogsFullAccess

Role name: EC2-S3-CloudWatch-Role
Description: Allows EC2 to access S3 and CloudWatch
```

Click **Create role**

---

## Step 5: Create EC2 Instance (10 minutes)

### 5.1 Create Security Group for EC2

**EC2 → Security Groups → Create security group**

```yaml
Name: ec2-web-server-sg
Description: Security group for web servers
VPC: production-vpc

Inbound rules:
  1. SSH access:
     Type: SSH
     Protocol: TCP
     Port: 22
     Source: My IP (for your IP only)
     Description: SSH access from my IP
  
  2. HTTP access:
     Type: HTTP
     Protocol: TCP
     Port: 80
     Source: Anywhere-IPv4 (0.0.0.0/0)
     Description: HTTP access
  
  3. HTTPS access:
     Type: HTTPS
     Protocol: TCP
     Port: 443
     Source: Anywhere-IPv4 (0.0.0.0/0)
     Description: HTTPS access
  
  4. Application port:
     Type: Custom TCP
     Protocol: TCP
     Port: 3000
     Source: Anywhere-IPv4 (0.0.0.0/0)
     Description: Node.js application port

Outbound rules:
  Keep default (All traffic to 0.0.0.0/0)
```

Click **Create security group**

### 5.2 Update RDS Security Group

**EC2 → Security Groups → rds-security-group → Edit inbound rules**

```yaml
Edit existing rule:
  Type: PostgreSQL
  Protocol: TCP
  Port: 5432
  Source: Custom → Select ec2-web-server-sg
  Description: Allow PostgreSQL from EC2 web servers
```

Click **Save rules**

### 5.3 Launch EC2 Instance

**EC2 → Instances → Launch instance**

```yaml
Name: web-server-1

Application and OS Images:
  Quick Start: Ubuntu
  AMI: Ubuntu Server 22.04 LTS (64-bit x86)

Instance type:
  Free tier: t2.micro
  Production: t3.small or t3.medium

Key pair:
  Create new key pair
    Name: production-app-key
    Type: RSA
    Format: .pem (for Mac/Linux) or .ppk (for Windows/PuTTY)
  ⚠️ DOWNLOAD AND SAVE THIS FILE!

Network settings:
  VPC: production-vpc
  Subnet: public-subnet-1a
  Auto-assign public IP: Enable
  
  Firewall (security groups):
    Select existing security group: ec2-web-server-sg

Configure storage:
  Root volume:
    Size: 20 GB
    Volume type: gp3
    Encrypted: Yes

Advanced details:
  IAM instance profile: EC2-S3-CloudWatch-Role
  
  User data (optional - for auto-setup):
```

Paste this in User data (optional):

```bash
#!/bin/bash
# Update system
apt-get update
apt-get upgrade -y

# Install Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
apt-get install -y nodejs

# Install PM2
npm install -g pm2

# Install PostgreSQL client
apt-get install -y postgresql-client

# Install Git
apt-get install -y git

# Create app directory
mkdir -p /var/www/app
chown ubuntu:ubuntu /var/www/app
```

Click **Launch instance**

**⏰ Wait 2-3 minutes for instance to start**

**Save these details:**
```
Instance ID: i-0123456789abcdef
Public IP: 54.123.45.67
Private IP: 10.0.1.45
Key file: ~/Downloads/production-app-key.pem
```

---

## Step 6: Connect and Setup Backend (20 minutes)

### 6.1 Connect to EC2

```bash
# Move key to safe location
mkdir -p ~/.ssh
mv ~/Downloads/production-app-key.pem ~/.ssh/
chmod 400 ~/.ssh/production-app-key.pem

# Connect to EC2 (replace with YOUR public IP)
ssh -i ~/.ssh/production-app-key.pem ubuntu@54.123.45.67
```

### 6.2 Verify Installation (if you used User Data)

```bash
# Check Node.js
node --version  # Should show v18.x.x

# Check npm
npm --version   # Should show 9.x.x

# Check PM2
pm2 --version   # Should show 5.x.x
```

If not installed (skipped User Data), run:

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PM2
sudo npm install -g pm2

# Install PostgreSQL client
sudo apt install postgresql-client -y

# Install Git
sudo apt install git -y
```

### 6.3 Create Application Directory

```bash
# Create app directory
sudo mkdir -p /var/www/app
sudo chown ubuntu:ubuntu /var/www/app
cd /var/www/app

# Initialize Node.js project
npm init -y
```

### 6.4 Install Dependencies

```bash
npm install express pg aws-sdk bcryptjs jsonwebtoken cors dotenv uuid
```

### 6.5 Create Environment File

```bash
nano .env
```

Paste this (replace with YOUR actual values):

```env
# Server Configuration
PORT=3000
NODE_ENV=production

# RDS Database Configuration
DB_HOST=production-db.xxxxxxxxxxxxx.us-east-1.rds.amazonaws.com
DB_PORT=5432
DB_NAME=appdb
DB_USER=postgres
DB_PASSWORD=YourActualRDSPassword123!

# JWT Configuration
JWT_SECRET=change-this-to-a-very-long-random-string-12345
JWT_EXPIRATION=7d

# AWS S3 Configuration
AWS_REGION=us-east-1
AWS_S3_BUCKET=production-app-images-john-2024-4567

# Application Configuration
ALLOWED_ORIGINS=*
```

Save: `Ctrl+X`, `Y`, `Enter`

### 6.6 Create Backend Files

Copy all backend code from **BACKEND.md**. Create these files:

**Main server file:**
```bash
nano server.js
```
Copy the "Server Setup" section from BACKEND.md

**Database configuration:**
```bash
mkdir -p config
nano config/database.js
```
Copy the "Database Connection" section from BACKEND.md

**Authentication middleware:**
```bash
mkdir -p middleware
nano middleware/auth.js
```
Copy the "Authentication Middleware" section from BACKEND.md

**Routes:**
```bash
mkdir -p routes

# Auth routes
nano routes/auth.js
# Copy "Auth Routes" section from BACKEND.md

# Items routes
nano routes/items.js
# Copy "Items Routes" section from BACKEND.md

# Images routes
nano routes/images.js
# Copy "Image Upload Routes" section from BACKEND.md
```

---

## Step 7: Setup Database Tables (5 minutes)

### 7.1 Connect to RDS

```bash
# From EC2, connect to RDS (enter password when prompted)
psql -h production-db.xxxxxxxxxxxxx.us-east-1.rds.amazonaws.com -U postgres -d appdb
```

### 7.2 Create Tables

Paste this SQL:

```sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    avatar_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Items table
CREATE TABLE items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_items_user_id ON items(user_id);
CREATE INDEX idx_items_created_at ON items(created_at DESC);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply trigger to users table
CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON users 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Apply trigger to items table
CREATE TRIGGER update_items_updated_at 
    BEFORE UPDATE ON items 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Verify tables created
\dt

-- Exit
\q
```

---

## Step 8: Start Backend Application (5 minutes)

### 8.1 Test Backend

```bash
cd /var/www/app

# Test the server
node server.js
```

You should see:
```
Server running on port 3000
```

Press `Ctrl+C` to stop

### 8.2 Start with PM2

```bash
# Start application
pm2 start server.js --name "api-server"

# Save PM2 configuration
pm2 save

# Setup PM2 to start on boot
pm2 startup

# Copy and run the command PM2 shows

# Check status
pm2 status

# View logs
pm2 logs api-server --lines 50
```

### 8.3 Test API Endpoints

```bash
# Test health check
curl http://localhost:3000/health

# Should return: {"status":"healthy","timestamp":"..."}

# Test from outside (use your public IP)
curl http://54.123.45.67:3000/health
```

---

## Step 9: Configure Mobile App (5 minutes)

### 9.1 Update Environment Configuration

Edit `src/config/environment.ts`:

```typescript
const ENV: EnvironmentConfig = {
  // Use your EC2 Public IP
  API_URL: __DEV__ 
    ? 'http://54.123.45.67:3000/api'  // Replace with YOUR EC2 IP
    : 'http://54.123.45.67:3000/api', // Same for now
  
  API_TIMEOUT: 30000,
  
  // Use your S3 bucket name
  S3_BUCKET: 'production-app-images-john-2024-4567', // Replace with YOUR bucket
  S3_REGION: 'us-east-1',
  
  CLOUDFRONT_URL: undefined,
  
  ENV: __DEV__ ? 'development' : 'production',
};

export default ENV;
```

### 9.2 Test Mobile App

```bash
# In your project directory
cd expo-aws-app

# Install dependencies (if not already done)
npm install

# Start development server
npm start

# Run on device/simulator
# Press 'a' for Android or 'i' for iOS
```

### 9.3 Test Features

1. **Register new user**
   - Name: Test User
   - Email: test@example.com
   - Password: password123

2. **Login with credentials**

3. **Create item without image**

4. **Create item with image** (tests S3 upload)

5. **Edit and delete items**

✅ **Single EC2 setup complete!**

---

# Part 2: Upgrade to Load Balancer (Production)

Now that your single EC2 instance is working, let's add high availability with a Load Balancer.

## Why Add Load Balancer?

Benefits:
- ✅ High availability (if one server fails, others handle traffic)
- ✅ Better performance (distribute load across servers)
- ✅ Zero downtime deployments
- ✅ SSL/HTTPS support
- ✅ Health checks
- ✅ Auto-scaling capability

---

## Step 10: Create Additional EC2 Instances (15 minutes)

### 10.1 Create AMI from Current Instance

**EC2 → Instances → Select web-server-1 → Actions → Image and templates → Create image**

```yaml
Image name: web-server-production-v1
Image description: Production web server with Node.js backend
Reboot instance: No

Tags:
  Name: web-server-production-ami
  Environment: production
```

Click **Create image**

⏰ Wait 5-10 minutes for AMI creation

### 10.2 Launch Instance from AMI

**EC2 → AMIs → Select your AMI → Launch instance from AMI**

```yaml
Name: web-server-2

Instance type: Same as server-1 (t3.small)

Key pair: production-app-key (same as before)

Network settings:
  VPC: production-vpc
  Subnet: public-subnet-1b (DIFFERENT from server-1)
  Auto-assign public IP: Enable
  Security group: ec2-web-server-sg (same as before)

Storage: Same as server-1

Advanced details:
  IAM instance profile: EC2-S3-CloudWatch-Role
```

Click **Launch instance**

**Optional: Launch 3rd instance** (for even better redundancy)
- Name: web-server-3
- Subnet: public-subnet-1a (can be same as server-1)
- Everything else same

---

## Step 11: Create Target Group (5 minutes)

**EC2 → Target Groups → Create target group**

```yaml
Basic configuration:
  Choose target type: Instances
  Target group name: production-backend-tg
  Protocol: HTTP
  Port: 3000
  VPC: production-vpc
  Protocol version: HTTP1

Health checks:
  Health check protocol: HTTP
  Health check path: /health
  
Advanced health check settings:
  Healthy threshold: 2 consecutive checks
  Unhealthy threshold: 3 consecutive checks
  Timeout: 5 seconds
  Interval: 30 seconds
  Success codes: 200

Tags:
  Name: production-backend-tg
  Environment: production
```

Click **Next**

### Register Targets:

```yaml
Available instances:
  ✅ Select web-server-1
  ✅ Select web-server-2
  ✅ Select web-server-3 (if created)

Ports for the selected instances: 3000
```

Click **Include as pending below**

Click **Create target group**

⏰ Wait 1-2 minutes, then refresh. All instances should show "healthy" status.

---

## Step 12: Create Application Load Balancer (10 minutes)

**EC2 → Load Balancers → Create Load Balancer**

Select **Application Load Balancer**

```yaml
Basic configuration:
  Load balancer name: production-app-alb
  Scheme: Internet-facing
  IP address type: IPv4

Network mapping:
  VPC: production-vpc
  Mappings:
    ✅ us-east-1a → public-subnet-1a
    ✅ us-east-1b → public-subnet-1b

Security groups:
  Create new security group:
    Name: alb-security-group
    Description: Security group for Application Load Balancer
    VPC: production-vpc
    
    Inbound rules:
      Type: HTTP
      Port: 80
      Source: 0.0.0.0/0
      Description: Allow HTTP from internet
      
      Type: HTTPS
      Port: 443
      Source: 0.0.0.0/0
      Description: Allow HTTPS from internet
    
    Outbound rules:
      All traffic to 0.0.0.0/0

Listeners and routing:
  Listener 1:
    Protocol: HTTP
    Port: 80
    Default action: Forward to production-backend-tg

Tags:
  Name: production-app-alb
  Environment: production
```

Click **Create load balancer**

⏰ Wait 3-5 minutes for ALB to become active

**Save the DNS name:**
```
DNS: production-app-alb-1234567890.us-east-1.elb.amazonaws.com
```

---

## Step 13: Update EC2 Security Group (5 minutes)

Now that we have ALB, EC2 instances should only accept traffic from the Load Balancer, not directly from the internet.

**EC2 → Security Groups → ec2-web-server-sg → Edit inbound rules**

**Modify port 3000 rule:**

```yaml
Old rule:
  Type: Custom TCP
  Port: 3000
  Source: 0.0.0.0/0 (Anywhere)

New rule:
  Type: Custom TCP
  Port: 3000
  Source: Custom → Select alb-security-group
  Description: Allow traffic from ALB only
```

**Keep these rules:**
- SSH (port 22) from your IP
- You can remove HTTP (80) and HTTPS (443) if they exist, ALB handles those

Click **Save rules**

---

## Step 14: Test Load Balancer (5 minutes)

### 14.1 Test Health Check

```bash
# Test ALB endpoint (replace with your ALB DNS)
curl http://production-app-alb-1234567890.us-east-1.elb.amazonaws.com/health

# Should return: {"status":"healthy","timestamp":"..."}
```

### 14.2 Test API Endpoints

```bash
# Test registration endpoint
curl -X POST http://production-app-alb-1234567890.us-east-1.elb.amazonaws.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","password":"password123"}'

# Should return user data and token
```

### 14.3 Verify Load Distribution

```bash
# Make multiple requests and check which server responds
for i in {1..10}; do
  curl http://production-app-alb-1234567890.us-east-1.elb.amazonaws.com/health
  echo ""
  sleep 1
done

# You can add server identification to your health endpoint to see distribution
```

---

## Step 15: Update Mobile App for Production (5 minutes)

### 15.1 Update Environment Configuration

Edit `src/config/environment.ts`:

```typescript
const ENV: EnvironmentConfig = {
  // Use Load Balancer DNS for production
  API_URL: __DEV__ 
    ? 'http://54.123.45.67:3000/api'  // Development: Direct EC2
    : 'http://production-app-alb-1234567890.us-east-1.elb.amazonaws.com/api', // Production: ALB
  
  API_TIMEOUT: 30000,
  
  S3_BUCKET: 'production-app-images-john-2024-4567',
  S3_REGION: 'us-east-1',
  
  CLOUDFRONT_URL: undefined,
  
  ENV: __DEV__ ? 'development' : 'production',
};

export default ENV;
```

### 15.2 Test in Production Mode

```bash
# Build for production
expo build:ios
# or
expo build:android

# Or test with EAS
eas build --platform ios --profile production
```

---

## Step 16: Enable HTTPS with SSL Certificate (Optional - 20 minutes)

### 16.1 Request SSL Certificate

**AWS Certificate Manager → Request certificate**

```yaml
Certificate type: Request a public certificate

Domain names:
  Fully qualified domain name: api.yourdomain.com
  Add another name: yourdomain.com (optional)

Validation method: DNS validation
```

Click **Request**

### 16.2 Validate Certificate

**Follow ACM instructions to add CNAME records to your domain's DNS**

Example (in your domain registrar):
```
Type: CNAME
Name: _abc123.api.yourdomain.com
Value: _xyz456.acm-validations.aws.
```

⏰ Wait 5-30 minutes for validation

### 16.3 Add HTTPS Listener to ALB

**Load Balancers → production-app-alb → Listeners → Add listener**

```yaml
Protocol: HTTPS
Port: 443
Default action: Forward to production-backend-tg

Security policy: ELBSecurityPolicy-2016-08
Default SSL certificate:
  From ACM: Select your validated certificate
```

Click **Add**

### 16.4 Update Mobile App

```typescript
API_URL: 'https://api.yourdomain.com/api'
```

---

## Step 17: Enable Auto Scaling (Optional - 15 minutes)

### 17.1 Create Launch Template

**EC2 → Launch Templates → Create launch template**

```yaml
Name: production-web-server-template

AMI: Select your web-server-production-v1 AMI
Instance type: t3.small
Key pair: production-app-key
Network settings:
  Subnet: Don't include
  Security groups: ec2-web-server-sg
  
Advanced details:
  IAM instance profile: EC2-S3-CloudWatch-Role
```

### 17.2 Create Auto Scaling Group

**EC2 → Auto Scaling Groups → Create Auto Scaling group**

```yaml
Name: production-asg

Launch template: production-web-server-template

VPC: production-vpc
Subnets:
  ✅ public-subnet-1a
  ✅ public-subnet-1b

Load balancing:
  Attach to an existing load balancer
  Choose from load balancer target groups
  Target group: production-backend-tg

Health checks:
  ELB health check: Enable
  Grace period: 300 seconds

Group size:
  Desired capacity: 2
  Minimum capacity: 2
  Maximum capacity: 5

Scaling policies:
  Target tracking scaling policy
  Metric type: Average CPU utilization
  Target value: 70
```

---

## 📊 Architecture Comparison

### Before (Single EC2):
```
Mobile App → EC2 (54.123.45.67) → RDS + S3

Issues:
❌ Single point of failure
❌ No redundancy
❌ Manual scaling
❌ Downtime during updates
```

### After (With ELB):
```
Mobile App → ALB → EC2-1 (10.0.1.45) → RDS + S3
                 → EC2-2 (10.0.2.12)
                 → EC2-3 (10.0.1.89)

Benefits:
✅ High availability
✅ Automatic failover
✅ Load distribution
✅ Zero downtime updates
✅ SSL/HTTPS support
✅ Auto-scaling ready
```

---

## 💰 Cost Breakdown

### Single EC2 (Part 1):
```
EC2 t3.small: $15/month
RDS db.t3.small: $25/month
S3 (10GB): $1/month
Data transfer: $5/month
Total: ~$46/month
```

### With ELB (Part 2):
```
ALB: $16/month
3x EC2 t3.small: $45/month
RDS db.t3.small: $25/month
S3 (10GB): $1/month
Data transfer: $10/month
Total: ~$97/month
```

With Auto Scaling (scales down when not needed):
```
Average: ~$70-80/month
```

---

## ✅ Testing Checklist

### Single EC2 Tests:
- [ ] Can SSH into EC2
- [ ] Backend is running (pm2 status)
- [ ] Health endpoint returns 200
- [ ] Can connect to RDS from EC2
- [ ] Tables created successfully
- [ ] Mobile app can register user
- [ ] Mobile app can login
- [ ] Can create items
- [ ] Can upload images to S3
- [ ] Images display in app

### Load Balancer Tests:
- [ ] ALB status is "active"
- [ ] All targets are "healthy"
- [ ] ALB health endpoint works
- [ ] Can access API through ALB
- [ ] Mobile app works with ALB URL
- [ ] Traffic distributes across instances
- [ ] One instance can fail, app still works
- [ ] HTTPS works (if configured)

---

## 🚀 Deployment Workflow

### Initial Deployment:
1. Make code changes locally
2. SSH to EC2: `ssh -i ~/.ssh/production-app-key.pem ubuntu@EC2_IP`
3. Update code: `cd /var/www/app && git pull`
4. Restart: `pm2 restart api-server`
5. Check logs: `pm2 logs`

### With Load Balancer (Zero Downtime):
1. Update one instance at a time
2. ALB automatically routes traffic away from unhealthy instance
3. Instance updates and becomes healthy again
4. Repeat for other instances

---

## 📚 Summary

You now have:
- ✅ Production VPC with proper networking
- ✅ RDS database with backups
- ✅ S3 bucket for images
- ✅ Multiple EC2 instances
- ✅ Application Load Balancer
- ✅ High availability setup
- ✅ Auto-scaling capability (optional)
- ✅ HTTPS support (optional)

Your app is now production-ready! 🎉