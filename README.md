# AWS-Expo Application

This is a React Native (Expo) application backed by a robust AWS infrastructure.

## Infrastructure Architecture

The application utilizes the following AWS services:

- **EC2 (Elastic Compute Cloud)**: Hosts the Node.js backend server.
- **RDS (Relational Database Service)**: Managed PostgreSQL database for persistent data storage.
- **S3 (Simple Storage Service)**: Stores user uploads (avatars, item images).

### Architecture Flow
1. **Mobile Client**: React Native app (Expo).
2. **Load Balancer**: Distributes traffic (Port 80/443).
3. **Backend Server**: EC2 Instance running Node.js API.
4. **Data Layer**: 
    - RDS (PostgreSQL) on port 5432.
    - S3 Bucket for object storage.

## Network Configuration

The VPC is configured to allow traffic on the following critical ports:

| Port | Protocol | Purpose |
|------|----------|---------|
| 80 | HTTP | Standard web traffic |
| 443 | HTTPS | Secure web traffic |
| 3000 | TCP | Backend API Server (Node.js) |
| 5432 | TCP | PostgreSQL Database Access |

## Security & Access Control

- **IAM Roles**: The EC2 instance is assigned an IAM role with policies granting access to:
    - **Amazon RDS**: For database connectivity.
    - **Amazon S3**: For reading/writing user uploaded files.

## Deployment

The backend application is deployed on the EC2 instance at:
` /var/www/app`

**Process Management**:
- **PM2** is used to keep the backend server running and manage application processes.
