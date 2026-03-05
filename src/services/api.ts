// API service for login and transaction upload
const BASE_URL = 'https://api-1.torkzo.com';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user?: any;
}

export interface TransactionData {
  date: string;
  description: string;
  type: 'income' | 'expense';
  amount: string;
  category_id: number;
  created_by: number;
}

export class ApiService {
  private static getAuthToken(): string | null {
    return localStorage.getItem('auth_token');
  }

  private static setAuthToken(token: string): void {
    localStorage.setItem('auth_token', token);
  }

  public static clearAuthToken(): void {
    localStorage.removeItem('auth_token');
  }

  public static isAuthenticated(): boolean {
    return !!this.getAuthToken();
  }

  public static async login(credentials: LoginCredentials): Promise<LoginResponse> {
    try {
      const response = await fetch(`${BASE_URL}/api/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(credentials),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Login failed: ${response.status}`);
      }

      const data: LoginResponse = await response.json();
      
      if (data.token) {
        this.setAuthToken(data.token);
      }

      return data;
    } catch (error: any) {
      console.error('Login error:', error);
      throw new Error(error.message || 'Login failed. Please check your connection.');
    }
  }

  public static async uploadTransactions(transactions: TransactionData[]): Promise<void> {
    const token = this.getAuthToken();
    
    if (!token) {
      throw new Error('Not authenticated. Please login first.');
    }

    try {
      const response = await fetch(`${BASE_URL}/api/transactions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(transactions),
      });

      if (!response.ok) {
        if (response.status === 401) {
          this.clearAuthToken();
          throw new Error('Authentication expired. Please login again.');
        }
        
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Upload failed: ${response.status}`);
      }

      // Success - no need to return data for POST
    } catch (error: any) {
      console.error('Upload error:', error);
      throw new Error(error.message || 'Upload failed. Please check your connection.');
    }
  }
}
