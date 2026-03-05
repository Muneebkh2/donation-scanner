export interface DonationRecord {
  id: string;
  receipt_number?: string;
  date: string;
  description: string;
  type: 'income' | 'expense';
  amount: number;
  category_id: number;
  attachment_url?: string;
  created_by: number;
}

export interface ParsedData {
  records: DonationRecord[];
  confidence: number;
  rawText: string;
}
