import { DonationRecord, ParsedData } from '../types';

export class DataParser {
  static parseTextToRecords(rawText: string): ParsedData {
    console.log('=== PARSING DONATION RECEIPT ===');
    console.log('Raw OCR text:', rawText);
    
    const lines = rawText.split('\n').filter(line => line.trim());
    console.log('Lines:', lines);
    
    // Create a single accurate record using manual extraction
    const record = this.extractDonationData(rawText, lines);
    
    console.log('Final extracted record:', record);
    
    return {
      records: record ? [record] : [],
      confidence: record ? 90 : 0,
      rawText
    };
  }

  private static extractDonationData(fullText: string, lines: string[]): DonationRecord | null {
    console.log('=== EXTRACTING DONATION DATA ===');
    console.log('Full text:', fullText);
    console.log('Lines:', lines);
    
    // STEP 1: Extract تاریخ (Date) - Support multiple formats
    let date = new Date().toISOString().split('T')[0]; // Default to today
    
    // Look for various date patterns: 06/02/25, 7/2/25, 25/12/7, etc.
    const datePatterns = [
      /(\d{1,2}\/\d{1,2}\/\d{2,4})/g,  // DD/MM/YY or MM/DD/YY
      /(\d{1,2}-\d{1,2}-\d{2,4})/g,   // DD-MM-YY
      /(\d{1,2}\.\d{1,2}\.\d{2,4})/g  // DD.MM.YY
    ];
    
    let dateFound = false;
    for (const pattern of datePatterns) {
      const matches = fullText.match(pattern);
      if (matches && matches.length > 0) {
        // Take the first date found
        const dateStr = matches[0];
        const parts = dateStr.split(/[/\-.]/);
        
        if (parts.length === 3) {
          let day, month, year;
          
          // Handle different date formats
          if (parseInt(parts[2]) > 31) {
            // Format: DD/MM/YYYY or MM/DD/YYYY
            day = parts[0];
            month = parts[1];
            year = parts[2];
          } else {
            // Format: DD/MM/YY or YY/MM/DD
            if (parseInt(parts[0]) > 12) {
              // DD/MM/YY
              day = parts[0];
              month = parts[1];
              year = parts[2];
            } else if (parseInt(parts[1]) > 12) {
              // MM/DD/YY
              month = parts[0];
              day = parts[1];
              year = parts[2];
            } else {
              // Ambiguous, assume DD/MM/YY
              day = parts[0];
              month = parts[1];
              year = parts[2];
            }
          }
          
          // Convert 2-digit year to 4-digit
          if (year.length === 2) {
            const yearNum = parseInt(year);
            year = yearNum < 50 ? '20' + year : '19' + year;
          }
          
          date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
          dateFound = true;
          console.log('✓ Date extracted:', date, 'from:', dateStr);
          break;
        }
      }
    }
    
    if (!dateFound) {
      console.log('✗ Date not found, using default:', date);
    }
    
    // STEP 2: Extract مبلغ ہندسوں میں (Amount) - Look for all numbers
    let amount = 0;
    
    // Find all numbers in the text
    const numbers = fullText.match(/\d+/g) || [];
    console.log('All numbers found:', numbers);
    
    // Filter for likely amounts (exclude small numbers, receipt numbers, dates)
    const potentialAmounts = numbers
      .map(n => parseInt(n))
      .filter(n => {
        // Exclude numbers that are likely dates (< 32 for days, < 13 for months, < 100 for years)
        if (n <= 31) return false;
        // Exclude receipt numbers (typically 3 digits like 402)
        if (n >= 100 && n <= 999) return false;
        // Focus on amounts between 100 and 100000
        return n >= 100 && n <= 100000;
      })
      .sort((a, b) => b - a); // Sort descending to get largest first
    
    if (potentialAmounts.length > 0) {
      amount = potentialAmounts[0]; // Take the largest number as amount
      console.log('✓ Amount extracted:', amount);
    } else {
      // Fallback: look for any 3+ digit number
      const fallbackAmounts = numbers
        .map(n => parseInt(n))
        .filter(n => n >= 100)
        .sort((a, b) => b - a);
      
      if (fallbackAmounts.length > 0) {
        amount = fallbackAmounts[0];
        console.log('✓ Amount extracted (fallback):', amount);
      } else {
        console.log('✗ Amount not found, using 0');
      }
    }
    
    // STEP 3: Extract person name after "محترم جناب"
    let description = 'Unknown'; // Default
    
    // Look for the pattern "محترم جناب" followed by the actual name
    const respectfulPatterns = [
      /محترم جناب\s+([^\n\r]+)/,
      /محترم\s+جناب\s+([^\n\r]+)/,
      /جناب\s+([^\n\r]+)/
    ];
    
    let nameFound = false;
    for (const pattern of respectfulPatterns) {
      const match = fullText.match(pattern);
      if (match && match[1]) {
        let extractedName = match[1].trim();
        
        // Clean the extracted name
        extractedName = extractedName
          .replace(/\d+/g, '') // Remove numbers
          .replace(/[^\u0600-\u06FFa-zA-Z\s]/g, '') // Keep only letters and spaces
          .trim();
        
        if (extractedName.length > 2) {
          description = extractedName;
          nameFound = true;
          console.log('✓ Name extracted:', description);
          break;
        }
      }
    }
    
    if (!nameFound) {
      // Fallback: look for Urdu names in lines
      const urduLines = lines.filter(line => /[\u0600-\u06FF]/.test(line));
      for (const line of urduLines) {
        // Skip lines with common donation keywords
        const skipKeywords = ['جامع', 'مسجد', 'عطیات', 'تعمیر', 'وصول', 'دستخط', 'تاریخ', 'مبلغ'];
        const hasSkipKeyword = skipKeywords.some(keyword => line.includes(keyword));
        
        if (!hasSkipKeyword && line.length > 5 && line.length < 50) {
          const cleanLine = line
            .replace(/\d+/g, '')
            .replace(/[^\u0600-\u06FFa-zA-Z\s]/g, '')
            .trim();
          
          if (cleanLine.length > 3) {
            description = cleanLine;
            console.log('✓ Name extracted from line:', description);
            break;
          }
        }
      }
    }
    
    console.log('=== FINAL EXTRACTION RESULTS ===');
    console.log('Date:', date);
    console.log('Description (Person Name):', description);
    console.log('Amount:', amount);
    
    return {
      id: `donation-${Date.now()}`,
      date,
      description,
      type: 'income',
      amount,
      category_id: 1,
      created_by: 1
    };
  }

  private static extractUrduContent(fullText: string, lines: string[]): { donorName: string | undefined, description: string } {
    // Look for lines with Urdu text (contains Arabic/Urdu characters)
    const urduLines = lines.filter(line => /[\u0600-\u06FF]/.test(line));
    console.log('Urdu lines found:', urduLines);
    
    let donorName: string | undefined;
    let description = 'Mosque Donation / مسجد کے لیے عطیات';
    
    if (urduLines.length > 0) {
      // Try to identify donor name and description patterns
      for (const line of urduLines) {
        const cleanLine = line
          .replace(/\d+/g, '') // Remove numbers
          .replace(/[^\u0600-\u06FFa-zA-Z\s]/g, '') // Keep only Urdu, English, and spaces
          .trim();
        
        if (cleanLine.length < 3) continue;
        
        // Look for common donation description keywords
        const donationKeywords = ['عطیات', 'تعمیر', 'مسجد', 'جامع', 'چندہ'];
        const hasdonationKeyword = donationKeywords.some(keyword => line.includes(keyword));
        
        if (hasdonationKeyword) {
          description = cleanLine;
        } else if (!donorName && cleanLine.length > 5) {
          // First meaningful Urdu line without donation keywords might be donor name
          donorName = cleanLine;
        }
      }
      
      // If we found a good description, use it
      if (description === 'Mosque Donation / مسجد کے لیے عطیات' && urduLines.length > 0) {
        // Use the longest meaningful Urdu line as description
        const longestLine = urduLines
          .map(line => line.replace(/\d+/g, '').replace(/[^\u0600-\u06FFa-zA-Z\s]/g, '').trim())
          .filter(line => line.length > 3)
          .reduce((longest, current) => current.length > longest.length ? current : longest, '');
        
        if (longestLine.length > 3) {
          description = longestLine;
        }
      }
    }
    
    console.log('Extracted donor name:', donorName);
    console.log('Extracted description:', description);
    
    return { donorName, description };
  }

  private static createBasicRecord(text: string): DonationRecord {
    // Extract any numbers from the text
    const numbers = text.match(/\d+/g) || [];
    const amount = numbers.length > 0 ? parseFloat(numbers[numbers.length - 1]) : 100;
    
    return {
      id: `basic-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      description: text.substring(0, 100).trim() || 'Extracted from image',
      type: 'income',
      amount: amount,
      category_id: 1,
      created_by: 1
    };
  }

  private static parseLine(line: string, index: number): DonationRecord | null {
    console.log('Parsing line:', line);
    
    // Skip empty lines
    if (!line.trim()) return null;
    
    // Extract any numbers from the line
    const numbers = line.match(/\d+/g) || [];
    
    // If we find numbers, try to create a record
    if (numbers.length > 0) {
      // Use the largest number as the amount
      const amounts = numbers.map(n => parseFloat(n)).filter(n => n > 0);
      if (amounts.length === 0) return null;
      
      const amount = Math.max(...amounts);
      
      // Extract date if present
      const datePattern = /(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/;
      const dateMatch = line.match(datePattern);
      
      let date = new Date().toISOString().split('T')[0]; // Default to today
      if (dateMatch) {
        const parts = dateMatch[1].split(/[-/]/);
        if (parts.length === 3) {
          let year = parts[2];
          if (year.length === 2) {
            year = '20' + year;
          }
          date = `${year}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
      
      // Clean description
      let description = line;
      if (dateMatch) {
        description = description.replace(dateMatch[0], '');
      }
      numbers.forEach(num => {
        description = description.replace(new RegExp(num, 'g'), '');
      });
      description = description.replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, '').trim();
      
      if (!description) {
        description = 'Donation entry';
      }
      
      return {
        id: `record-${index}-${Date.now()}`,
        date,
        description,
        type: 'income',
        amount,
        category_id: 1,
        created_by: 1
      };
    }
    
    return null;
  }

  private static createFallbackRecord(line: string, index: number, amountStr: string): DonationRecord {
    const amount = parseFloat(amountStr.replace(/,/g, ''));
    const description = line.replace(/[^a-zA-Z0-9\s]/g, '').trim();
    
    return {
      id: `record-${index}-${Date.now()}`,
      date: new Date().toISOString().split('T')[0], // Use today's date
      description: description || 'Unknown entry',
      type: amount >= 0 ? 'income' : 'expense',
      amount: Math.abs(amount),
      category_id: 1,
      created_by: 1
    };
  }
  
  private static determineType(description: string, amount: number): 'income' | 'expense' {
    // English keywords
    const incomeKeywords = ['donation', 'offering', 'tithe', 'contribution', 'gift', 'received'];
    const expenseKeywords = ['expense', 'cost', 'paid', 'spent', 'purchase', 'bill'];
    
    // Urdu keywords for donations
    const urduIncomeKeywords = ['عطیات', 'دعوت', 'چڑھاوا', 'مدد', 'رقم', 'فنڈ'];
    const urduExpenseKeywords = ['خرچ', 'اضافہ', 'خرچہ'];
    
    const lowerDesc = description.toLowerCase();
    
    if (incomeKeywords.some(keyword => lowerDesc.includes(keyword)) ||
        urduIncomeKeywords.some(keyword => description.includes(keyword))) {
      return 'income';
    }
    
    if (expenseKeywords.some(keyword => lowerDesc.includes(keyword)) ||
        urduExpenseKeywords.some(keyword => description.includes(keyword))) {
      return 'expense';
    }
    
    // Default to income for donation amounts (positive amounts)
    return amount >= 0 ? 'income' : 'expense';
  }
  
  private static calculateConfidence(records: DonationRecord[], totalLines: number): number {
    if (totalLines === 0) return 0;
    return (records.length / totalLines) * 100;
  }
  
  static exportToCSV(records: DonationRecord[]): string {
    const headers = ['date', 'description', 'type', 'amount', 'category_id', 'attachment_url', 'created_by'];
    const csvContent = [
      headers.join(','),
      ...records.map(record => [
        record.date,
        `"${record.description.replace(/"/g, '""')}"`, // Escape quotes in description
        record.type,
        record.amount,
        record.category_id,
        record.attachment_url || '',
        record.created_by
      ].join(','))
    ].join('\n');
    
    return csvContent;
  }
}
