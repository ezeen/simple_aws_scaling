// src/config/environment.ts

/**
 * AWS Multi-Tier Architecture Configuration
 * 
 * Architecture Overview:
 * - Internet → Elastic Load Balancer → EC2 Instances (Web/API)
 * - EC2 Instances → RDS Database (PostgreSQL/MySQL)
 * - EC2 Instances → S3 Bucket (Static Content/Images)
 * 
 * Replace these values with your actual AWS infrastructure endpoints
 */

interface EnvironmentConfig {
  // API Configuration - Points to your Load Balancer or EC2
  API_URL: string;
  API_TIMEOUT: number;
  
  // S3 Configuration for image uploads
  S3_BUCKET: string;
  S3_REGION: string;
  
  // Optional: CloudFront CDN for faster S3 asset delivery
  CLOUDFRONT_URL?: string;
  
  // Environment
  ENV: 'development' | 'staging' | 'production';
}

const ENV: EnvironmentConfig = {
  API_URL: __DEV__ 
    ? 'http://public_ipv4:3000/api' //development
    : 'http://production-app-alb-1123456789.us-east-1.elb.amazonaws.com/api', //production
  
  // API request timeout (30 seconds)
  API_TIMEOUT: 30000,
  
  S3_BUCKET: 'multi-tier-app-images',
  S3_REGION: 'us-east-1', 
  
  // Optional: CloudFront distribution URL for S3 assets
  CLOUDFRONT_URL: 'https://xxxxxxxxxxxxxx.cloudfront.net',
  
  // Current environment
  ENV: __DEV__ ? 'development' : 'production',
};

export default ENV;
