// src/services/api.ts

import axios, { AxiosInstance, AxiosError } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ENV from '../config/environment';
import {
  User,
  AuthResponse,
  Item,
  ItemsResponse,
  CreateItemData,
  UpdateItemData,
  ImageUploadResponse,
  ApiError,
} from '../types';

/**
 * API Service for communicating with AWS EC2 backend
 * 
 * Architecture Flow:
 * Mobile App → Load Balancer → EC2 Instance → RDS/S3
 */

// Enhanced logging utility
const logger = {
  info: (message: string, data?: any) => {
    console.log(`[API INFO] ${message}`, data || '');
  },
  error: (message: string, error?: any) => {
    console.error(`[API ERROR] ${message}`, error || '');
  },
  request: (method: string, url: string, data?: any) => {
    console.log(`[API REQUEST] ${method.toUpperCase()} ${url}`);
    if (data) {
      console.log('[API REQUEST DATA]', JSON.stringify(data, null, 2));
    }
  },
  response: (method: string, url: string, status: number, data?: any) => {
    console.log(`[API RESPONSE] ${method.toUpperCase()} ${url} - Status: ${status}`);
    if (data) {
      console.log('[API RESPONSE DATA]', JSON.stringify(data, null, 2));
    }
  },
};

// Log environment configuration on startup
console.log('=== API CONFIGURATION ===');
console.log('API_URL:', ENV.API_URL);
console.log('API_TIMEOUT:', ENV.API_TIMEOUT);
console.log('ENVIRONMENT:', ENV.ENV);
console.log('S3_BUCKET:', ENV.S3_BUCKET);
console.log('S3_REGION:', ENV.S3_REGION);
console.log('========================');

// Create axios instance with base configuration
const api: AxiosInstance = axios.create({
  baseURL: ENV.API_URL,
  timeout: ENV.API_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token and log requests
api.interceptors.request.use(
  async (config) => {
    logger.info(`Preparing request to: ${config.baseURL}${config.url}`);
    
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
        logger.info('Auth token attached to request');
      } else {
        logger.info('No auth token found in storage');
      }
    } catch (error) {
      logger.error('Error retrieving auth token from AsyncStorage', error);
    }

    // Log full request details
    logger.request(
      config.method || 'unknown',
      `${config.baseURL}${config.url}`,
      config.data
    );
    
    return config;
  },
  (error: AxiosError) => {
    logger.error('Request interceptor error', error);
    return Promise.reject(error);
  }
);

// Response interceptor for error handling and logging
api.interceptors.response.use(
  (response) => {
    logger.response(
      response.config.method || 'unknown',
      `${response.config.baseURL}${response.config.url}`,
      response.status,
      response.data
    );
    return response;
  },
  async (error: AxiosError<ApiError>) => {
    // Comprehensive error logging
    console.error('=== API ERROR DETAILS ===');
    
    if (error.response) {
      // Server responded with error status
      logger.error('Server Error Response', {
        status: error.response.status,
        statusText: error.response.statusText,
        data: error.response.data,
        headers: error.response.headers,
      });
    } else if (error.request) {
      // Request was made but no response received
      logger.error('No Response Received', {
        message: 'The request was made but no response was received from the server',
        request: {
          url: error.config?.url,
          method: error.config?.method,
          baseURL: error.config?.baseURL,
          timeout: error.config?.timeout,
        },
        errorMessage: error.message,
      });
      console.error('Possible reasons:');
      console.error('1. AWS EC2 instance is not running');
      console.error('2. Security group rules blocking traffic');
      console.error('3. Backend server not listening on port 3000');
      console.error('4. Network connectivity issues');
      console.error('5. Incorrect IP address or endpoint');
    } else {
      // Something happened in setting up the request
      logger.error('Request Setup Error', {
        message: error.message,
        config: error.config,
      });
    }
    
    console.error('========================');

    // Handle 401 unauthorized
    if (error.response?.status === 401) {
      logger.info('Unauthorized - clearing auth storage');
      try {
        await AsyncStorage.multiRemove(['authToken', 'userData']);
      } catch (storageError) {
        logger.error('Error clearing AsyncStorage', storageError);
      }
    }
    
    return Promise.reject(error);
  }
);

// API Service with all endpoints organized by domain
const ApiService = {
  /**
   * Authentication Endpoints
   * Handles user registration, login, and session management
   */
  auth: {
    /**
     * Login user
     * @param email - User email
     * @param password - User password
     * @returns Authentication response with token and user data
     */
    login: async (email: string, password: string): Promise<AuthResponse> => {
      logger.info('=== LOGIN ATTEMPT ===');
      logger.info('Email:', email);
      
      try {
        const response = await api.post<AuthResponse>('/auth/login', { 
          email, 
          password 
        });
        
        logger.info('Login successful');
        
        if (response.data.token && response.data.user) {
          logger.info('Storing auth token and user data');
          await AsyncStorage.setItem('authToken', response.data.token);
          await AsyncStorage.setItem('userData', JSON.stringify(response.data.user));
          logger.info('Auth data stored successfully');
        } else {
          logger.error('Login response missing token or user data', response.data);
        }
        
        return response.data;
      } catch (error) {
        logger.error('Login failed', error);
        throw error;
      }
    },

    /**
     * Register new user
     * @param userData - User registration data
     * @returns Authentication response with token and user data
     */
    register: async (userData: {
      name: string;
      email: string;
      password: string;
    }): Promise<AuthResponse> => {
      logger.info('=== REGISTRATION ATTEMPT ===');
      logger.info('User Data:', { 
        name: userData.name, 
        email: userData.email,
        // Don't log password
      });
      
      try {
        logger.info('Sending registration request...');
        const response = await api.post<AuthResponse>('/auth/register', userData);
        
        logger.info('Registration successful!');
        logger.info('Response status:', response.status);
        
        if (response.data.token && response.data.user) {
          logger.info('Storing auth token and user data');
          await AsyncStorage.setItem('authToken', response.data.token);
          await AsyncStorage.setItem('userData', JSON.stringify(response.data.user));
          logger.info('Auth data stored successfully');
          logger.info('User registered:', response.data.user);
        } else {
          logger.error('Registration response missing token or user data', response.data);
        }
        
        return response.data;
      } catch (error) {
        logger.error('Registration failed', error);
        
        // Additional detailed error logging for registration
        if (axios.isAxiosError(error)) {
          if (error.code === 'ECONNABORTED') {
            logger.error('Request timeout - server took too long to respond');
          } else if (error.code === 'ERR_NETWORK') {
            logger.error('Network error - cannot reach server');
          }
        }
        
        throw error;
      }
    },

    /**
     * Logout current user
     */
    logout: async (): Promise<void> => {
      logger.info('=== LOGOUT ATTEMPT ===');
      
      try {
        await api.post('/auth/logout');
        logger.info('Logout request successful');
      } catch (error) {
        logger.error('Logout request failed', error);
      } finally {
        logger.info('Clearing local auth storage');
        await AsyncStorage.multiRemove(['authToken', 'userData']);
        logger.info('Auth storage cleared');
      }
    },

    /**
     * Get current authenticated user
     * @returns Current user data
     */
    getCurrentUser: async (): Promise<User> => {
      logger.info('=== GET CURRENT USER ===');
      
      try {
        const response = await api.get<User>('/auth/me');
        logger.info('Current user retrieved successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to get current user', error);
        throw error;
      }
    },
  },

  /**
   * Items CRUD Endpoints
   * Manages items stored in RDS database
   */
  items: {
    /**
     * Get all items with optional filtering
     * @param params - Query parameters (page, limit, search, etc.)
     * @returns Paginated items response
     */
    getAll: async (params: Record<string, any> = {}): Promise<ItemsResponse> => {
      logger.info('=== GET ALL ITEMS ===');
      logger.info('Query params:', params);
      
      try {
        const response = await api.get<ItemsResponse>('/items', { params });
        logger.info('Items retrieved successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to get items', error);
        throw error;
      }
    },

    /**
     * Get single item by ID
     * @param id - Item ID
     * @returns Item data
     */
    getById: async (id: string): Promise<Item> => {
      logger.info('=== GET ITEM BY ID ===');
      logger.info('Item ID:', id);
      
      try {
        const response = await api.get<Item>(`/items/${id}`);
        logger.info('Item retrieved successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to get item', error);
        throw error;
      }
    },

    /**
     * Create new item
     * @param itemData - Item creation data
     * @returns Created item
     */
    create: async (itemData: CreateItemData): Promise<Item> => {
      logger.info('=== CREATE ITEM ===');
      logger.info('Item data:', itemData);
      
      try {
        const response = await api.post<Item>('/items', itemData);
        logger.info('Item created successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to create item', error);
        throw error;
      }
    },

    /**
     * Update existing item
     * @param id - Item ID
     * @param itemData - Item update data
     * @returns Updated item
     */
    update: async (id: string, itemData: UpdateItemData): Promise<Item> => {
      logger.info('=== UPDATE ITEM ===');
      logger.info('Item ID:', id);
      logger.info('Update data:', itemData);
      
      try {
        const response = await api.put<Item>(`/items/${id}`, itemData);
        logger.info('Item updated successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to update item', error);
        throw error;
      }
    },

    /**
     * Delete item
     * @param id - Item ID
     * @returns Success response
     */
    delete: async (id: string): Promise<{ success: boolean; message: string }> => {
      logger.info('=== DELETE ITEM ===');
      logger.info('Item ID:', id);
      
      try {
        const response = await api.delete(`/items/${id}`);
        logger.info('Item deleted successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to delete item', error);
        throw error;
      }
    },
  },

  /**
   * Image Upload Endpoints
   * Handles image uploads to S3 bucket
   */
  images: {
    /**
     * Get presigned URL for uploading to S3
     * @param fileName - Name of the file
     * @param fileType - MIME type of the file
     * @returns Upload URL and public image URL
     */
    getUploadUrl: async (
      fileName: string,
      fileType: string
    ): Promise<ImageUploadResponse> => {
      logger.info('=== GET UPLOAD URL ===');
      logger.info('File name:', fileName);
      logger.info('File type:', fileType);
      
      try {
        const response = await api.post<ImageUploadResponse>('/images/upload-url', {
          fileName,
          fileType,
        });
        logger.info('Upload URL retrieved successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to get upload URL', error);
        throw error;
      }
    },

    /**
     * Upload image directly to S3 using presigned URL
     * @param presignedUrl - Presigned S3 URL
     * @param fileUri - Local file URI
     * @param fileType - MIME type
     */
    uploadToS3: async (
      presignedUrl: string,
      fileUri: string,
      fileType: string
    ): Promise<void> => {
      logger.info('=== UPLOAD TO S3 ===');
      logger.info('Presigned URL:', presignedUrl);
      logger.info('File URI:', fileUri);
      logger.info('File type:', fileType);
      
      try {
        const response = await fetch(fileUri);
        const blob = await response.blob();
        logger.info('File blob created, size:', blob.size);

        const uploadResponse = await fetch(presignedUrl, {
          method: 'PUT',
          body: blob,
          headers: {
            'Content-Type': fileType,
          },
        });

        logger.info('S3 upload response status:', uploadResponse.status);

        if (!uploadResponse.ok) {
          throw new Error('Failed to upload image to S3');
        }
        
        logger.info('Upload to S3 successful');
      } catch (error) {
        logger.error('Failed to upload to S3', error);
        throw error;
      }
    },

    /**
     * Complete upload flow: get presigned URL and upload to S3
     * @param fileUri - Local file URI
     * @param fileName - Name of the file
     * @param fileType - MIME type
     * @returns Public URL of uploaded image
     */
    upload: async (
      fileUri: string,
      fileName: string,
      fileType: string
    ): Promise<string> => {
      logger.info('=== COMPLETE IMAGE UPLOAD ===');
      
      try {
        // Step 1: Get presigned URL from backend (EC2)
        const { uploadUrl, imageUrl } = await ApiService.images.getUploadUrl(
          fileName,
          fileType
        );

        // Step 2: Upload directly to S3
        await ApiService.images.uploadToS3(uploadUrl, fileUri, fileType);

        // Step 3: Return the public URL (via CloudFront if configured)
        logger.info('Complete upload successful, image URL:', imageUrl);
        return imageUrl;
      } catch (error) {
        logger.error('Complete upload failed', error);
        throw error;
      }
    },

    /**
     * Delete image from S3
     * @param imageKey - S3 object key
     */
    delete: async (imageKey: string): Promise<{ success: boolean }> => {
      logger.info('=== DELETE IMAGE ===');
      logger.info('Image key:', imageKey);
      
      try {
        const response = await api.delete(`/images/${imageKey}`);
        logger.info('Image deleted successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to delete image', error);
        throw error;
      }
    },
  },

  /**
   * User Profile Endpoints
   */
  profile: {
    /**
     * Get user profile
     * @returns User profile data
     */
    get: async (): Promise<User> => {
      logger.info('=== GET PROFILE ===');
      
      try {
        const response = await api.get<User>('/profile');
        logger.info('Profile retrieved successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to get profile', error);
        throw error;
      }
    },

    /**
     * Update user profile
     * @param profileData - Profile update data
     * @returns Updated user data
     */
    update: async (profileData: Partial<User>): Promise<User> => {
      logger.info('=== UPDATE PROFILE ===');
      logger.info('Profile data:', profileData);
      
      try {
        const response = await api.put<User>('/profile', profileData);
        logger.info('Profile updated successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to update profile', error);
        throw error;
      }
    },

    /**
     * Update user avatar
     * @param avatarUrl - S3 URL of new avatar
     * @returns Updated user data
     */
    updateAvatar: async (avatarUrl: string): Promise<User> => {
      logger.info('=== UPDATE AVATAR ===');
      logger.info('Avatar URL:', avatarUrl);
      
      try {
        const response = await api.put<User>('/profile/avatar', { avatarUrl });
        logger.info('Avatar updated successfully');
        return response.data;
      } catch (error) {
        logger.error('Failed to update avatar', error);
        throw error;
      }
    },
  },
};

export default ApiService;
export { api };