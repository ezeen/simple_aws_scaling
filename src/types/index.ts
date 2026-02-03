// src/types/index.ts

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: User;
  message?: string;
}

export interface Item {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemsResponse {
  items: Item[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateItemData {
  title: string;
  description: string;
  imageUrl?: string;
}

export interface UpdateItemData {
  title?: string;
  description?: string;
  imageUrl?: string;
}

export interface ImageUploadResponse {
  uploadUrl: string;
  imageUrl: string;
  imageKey: string;
}

export interface ApiError {
  message: string;
  code?: string;
  statusCode?: number;
}

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  Home: undefined;
  CreateItem: undefined;
  ItemDetail: { item: Item };
  EditItem: { item: Item };
};
