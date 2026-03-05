import { DonationRecord } from '../types';

const STORAGE_KEY = 'donation_records';
const STORAGE_VERSION = '1.0';

interface StorageData {
  version: string;
  records: DonationRecord[];
  lastUpdated: string;
}

export class StorageService {
  static saveRecords(records: DonationRecord[]): void {
    try {
      const data: StorageData = {
        version: STORAGE_VERSION,
        records,
        lastUpdated: new Date().toISOString()
      };
      
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error('Failed to save records to localStorage:', error);
      // Handle quota exceeded error
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        alert('Storage full. Please export and clear some records.');
      }
    }
  }

  static loadRecords(): DonationRecord[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        return [];
      }

      const data: StorageData = JSON.parse(stored);
      
      // Check version compatibility
      if (data.version !== STORAGE_VERSION) {
        console.warn('Storage version mismatch, migrating data...');
        // Could add migration logic here
      }

      return data.records || [];
    } catch (error) {
      console.error('Failed to load records from localStorage:', error);
      return [];
    }
  }

  static addRecord(record: DonationRecord): void {
    const records = this.loadRecords();
    records.push(record);
    this.saveRecords(records);
  }

  static updateRecord(id: string, updatedRecord: Partial<DonationRecord>): void {
    const records = this.loadRecords();
    const index = records.findIndex(record => record.id === id);
    
    if (index !== -1) {
      records[index] = { ...records[index], ...updatedRecord };
      this.saveRecords(records);
    }
  }

  static deleteRecord(id: string): void {
    const records = this.loadRecords();
    const filteredRecords = records.filter(record => record.id !== id);
    this.saveRecords(filteredRecords);
  }

  static clearAllRecords(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('Failed to clear records from localStorage:', error);
    }
  }

  static getStorageSize(): number {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? new Blob([stored]).size : 0;
    } catch (error) {
      return 0;
    }
  }

  static getRecordCount(): number {
    return this.loadRecords().length;
  }

  static exportData(): string {
    const records = this.loadRecords();
    return JSON.stringify({
      version: STORAGE_VERSION,
      exportDate: new Date().toISOString(),
      records
    }, null, 2);
  }

  static importData(jsonData: string): boolean {
    try {
      const data = JSON.parse(jsonData);
      
      if (!data.records || !Array.isArray(data.records)) {
        throw new Error('Invalid data format');
      }

      // Validate records structure
      const validRecords = data.records.filter((record: any) => 
        record.id && 
        record.date && 
        record.description && 
        record.type && 
        typeof record.amount === 'number'
      );

      this.saveRecords(validRecords);
      return true;
    } catch (error) {
      console.error('Failed to import data:', error);
      return false;
    }
  }
}
