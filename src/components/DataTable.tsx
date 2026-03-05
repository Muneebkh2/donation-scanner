import React, { useState } from 'react';
import { DonationRecord } from '../types';
import { Download, Edit2, Save, X, Trash2, Calendar, DollarSign, Upload, Loader2 } from 'lucide-react';
import { DataParser } from '../utils/dataParser';
import { ApiService, TransactionData } from '../services/api';

interface DataTableProps {
  records: DonationRecord[];
  onRecordsUpdate: (records: DonationRecord[]) => void;
}

// Helper function to detect if text contains Urdu characters
const isUrduText = (text: string): boolean => {
  return /[\u0600-\u06FF]/.test(text);
};

export const DataTable: React.FC<DataTableProps> = ({ records, onRecordsUpdate }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<DonationRecord>>({});
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  console.log('DataTable rendered with records:', records.length, records);

  const handleEdit = (record: DonationRecord) => {
    setEditingId(record.id);
    setEditForm(record);
  };

  const handleSave = () => {
    if (editingId && editForm) {
      const updatedRecords = records.map(record =>
        record.id === editingId ? { ...record, ...editForm } : record
      );
      onRecordsUpdate(updatedRecords);
      setEditingId(null);
      setEditForm({});
    }
  };

  const handleCancel = () => {
    setEditingId(null);
    setEditForm({});
  };

  const handleDelete = (id: string) => {
    const updatedRecords = records.filter(record => record.id !== id);
    onRecordsUpdate(updatedRecords);
  };

  const handleExport = () => {
    const csvContent = DataParser.exportToCSV(records);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `donation-records-${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleUploadToDatabase = async () => {
    if (!ApiService.isAuthenticated()) {
      setUploadError('Please login first to upload data to the database.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadSuccess(false);

    try {
      // Convert DonationRecord to TransactionData format
      const transactions: TransactionData[] = records.map(record => ({
        date: record.date,
        description: record.description,
        type: record.type,
        amount: record.amount.toString(),
        category_id: 4, // Hardcoded as requested
        created_by: 1,  // Hardcoded as requested
      }));

      await ApiService.uploadTransactions(transactions);
      setUploadSuccess(true);
      
      // Clear success message after 3 seconds
      setTimeout(() => setUploadSuccess(false), 3000);
    } catch (error: any) {
      setUploadError(error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const totalIncome = records.filter(r => r.type === 'income').reduce((sum, r) => sum + r.amount, 0);
  const totalExpense = records.filter(r => r.type === 'expense').reduce((sum, r) => sum + r.amount, 0);
  const netAmount = totalIncome - totalExpense;

  if (records.length === 0) {
    return (
      <div className="w-full max-w-4xl mx-auto p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 text-center">
          <p className="text-gray-500">No records found. Capture and process an image to get started.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-2 sm:p-4">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-green-50">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="bg-blue-600 text-white p-2 rounded-lg">
                <DollarSign size={16} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-800">Donation Records</h2>
                <p className="text-xs text-gray-600">{records.length} entries</p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <button
                onClick={handleExport}
                className="flex items-center justify-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors shadow-md text-sm"
              >
                <Download size={14} />
                Export CSV
              </button>
              <button
                onClick={handleUploadToDatabase}
                disabled={isUploading || records.length === 0}
                className="flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors shadow-md text-sm"
              >
                {isUploading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload size={14} />
                    Upload to DB
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Upload Status Messages */}
          {uploadError && (
            <div className="mt-3 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              <strong>Upload Failed:</strong> {uploadError}
            </div>
          )}
          {uploadSuccess && (
            <div className="mt-3 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
              <strong>Success:</strong> {records.length} records uploaded to database successfully!
            </div>
          )}
          
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-gradient-to-r from-green-100 to-green-50 p-3 rounded-lg border border-green-200">
              <div className="flex items-center gap-2">
                <div className="bg-green-600 text-white p-1 rounded">
                  <DollarSign size={10} />
                </div>
                <p className="text-xs text-green-700 font-medium">Total Income</p>
              </div>
              <p className="text-lg font-bold text-green-800 mt-1">Rs. {totalIncome.toFixed(2)}</p>
            </div>
            <div className="bg-gradient-to-r from-red-100 to-red-50 p-3 rounded-lg border border-red-200">
              <div className="flex items-center gap-2">
                <div className="bg-red-600 text-white p-1 rounded">
                  <DollarSign size={10} />
                </div>
                <p className="text-xs text-red-700 font-medium">Total Expenses</p>
              </div>
              <p className="text-lg font-bold text-red-800 mt-1">Rs. {totalExpense.toFixed(2)}</p>
            </div>
            <div className="bg-gradient-to-r from-blue-100 to-blue-50 p-3 rounded-lg border border-blue-200">
              <div className="flex items-center gap-2">
                <div className="bg-blue-600 text-white p-1 rounded">
                  <DollarSign size={10} />
                </div>
                <p className="text-xs text-blue-700 font-medium">Net Amount</p>
              </div>
              <p className="text-lg font-bold text-blue-800 mt-1">Rs. {netAmount.toFixed(2)}</p>
            </div>
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="block sm:hidden">
          <div className="divide-y divide-gray-100">
            {records.map((record, index) => (
              <div key={record.id} className="p-4 hover:bg-gray-50">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex-1">
                    {record.receipt_number && (
                      <div className="mb-1">
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-xs font-medium border border-purple-200">
                          #{record.receipt_number}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 mb-1">
                      <Calendar size={14} className="text-gray-400" />
                      <span className="text-sm font-medium text-gray-900">
                        {editingId === record.id ? (
                          <input
                            type="date"
                            value={editForm.date || ''}
                            onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                          />
                        ) : (
                          record.date
                        )}
                      </span>
                    </div>
                    <div className={`mb-2 ${isUrduText(record.description) ? 'text-right' : 'text-left'}`}>
                      {editingId === record.id ? (
                        <input
                          type="text"
                          value={editForm.description || ''}
                          onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          placeholder="Enter description"
                        />
                      ) : (
                        <span 
                          className={`text-sm font-medium ${
                            isUrduText(record.description) 
                              ? 'text-gray-900 dir-rtl' 
                              : 'text-gray-900'
                          }`}
                        >
                          {record.description}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <DollarSign size={14} className="text-gray-400" />
                        {editingId === record.id ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editForm.amount || ''}
                            onChange={(e) => setEditForm({ ...editForm, amount: parseFloat(e.target.value) })}
                            className="w-20 px-2 py-1 border border-gray-300 rounded text-sm"
                          />
                        ) : (
                          <span className={`text-sm font-bold ${
                            record.type === 'income' ? 'text-green-600' : 'text-red-600'
                          }`}>
                            Rs. {record.amount.toFixed(2)}
                          </span>
                        )}
                      </div>
                      {editingId === record.id ? (
                        <select
                          value={editForm.type || 'income'}
                          onChange={(e) => setEditForm({ ...editForm, type: e.target.value as 'income' | 'expense' })}
                          className="px-2 py-1 border border-gray-300 rounded text-xs"
                        >
                          <option value="income">Income</option>
                          <option value="expense">Expense</option>
                        </select>
                      ) : (
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                          record.type === 'income' 
                            ? 'bg-green-100 text-green-800 border border-green-200' 
                            : 'bg-red-100 text-red-800 border border-red-200'
                        }`}>
                          {record.type === 'income' ? '📥' : '📤'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="ml-3">
                    {editingId === record.id ? (
                      <div className="flex gap-1">
                        <button
                          onClick={handleSave}
                          className="text-green-600 hover:text-green-800 p-1 rounded hover:bg-green-50"
                          title="Save"
                        >
                          <Save size={14} />
                        </button>
                        <button
                          onClick={handleCancel}
                          className="text-gray-600 hover:text-gray-800 p-1 rounded hover:bg-gray-50"
                          title="Cancel"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleEdit(record)}
                          className="text-blue-600 hover:text-blue-800 p-1 rounded hover:bg-blue-50"
                          title="Edit"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(record.id)}
                          className="text-red-600 hover:text-red-800 p-1 rounded hover:bg-red-50"
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Desktop Table View */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Receipt #
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  <div className="flex items-center gap-2">
                    <Calendar size={14} />
                    Date
                  </div>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Description
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Amount
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {records.map((record, index) => (
                <tr key={record.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-xs font-bold border border-purple-200">
                      {record.receipt_number ? `#${record.receipt_number}` : '-'}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Calendar size={14} className="text-gray-400" />
                      <span className="text-sm text-gray-900 font-medium">
                        {editingId === record.id ? (
                          <input
                            type="date"
                            value={editForm.date || ''}
                            onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                            className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        ) : (
                          record.date
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {editingId === record.id ? (
                      <input
                        type="text"
                        value={editForm.description || ''}
                        onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                        className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="Enter description"
                      />
                    ) : (
                      <div className={`max-w-sm ${isUrduText(record.description) ? 'text-right' : 'text-left'}`}>
                        <span 
                          className={`text-sm font-medium ${
                            isUrduText(record.description) 
                              ? 'text-gray-900 dir-rtl' 
                              : 'text-gray-900'
                          }`}
                          title={record.description}
                        >
                          {record.description}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {editingId === record.id ? (
                      <select
                        value={editForm.type || 'income'}
                        onChange={(e) => setEditForm({ ...editForm, type: e.target.value as 'income' | 'expense' })}
                        className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="income">Income</option>
                        <option value="expense">Expense</option>
                      </select>
                    ) : (
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                        record.type === 'income' 
                          ? 'bg-green-100 text-green-800 border border-green-200' 
                          : 'bg-red-100 text-red-800 border border-red-200'
                      }`}>
                        {record.type === 'income' ? '📥 Income' : '📤 Expense'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <DollarSign size={14} className="text-gray-400" />
                      {editingId === record.id ? (
                        <input
                          type="number"
                          step="0.01"
                          value={editForm.amount || ''}
                          onChange={(e) => setEditForm({ ...editForm, amount: parseFloat(e.target.value) })}
                          className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      ) : (
                        <span className={`text-sm font-bold ${
                          record.type === 'income' ? 'text-green-600' : 'text-red-600'
                        }`}>
                          Rs. {record.amount.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-center">
                    {editingId === record.id ? (
                      <div className="flex justify-center gap-2">
                        <button
                          onClick={handleSave}
                          className="text-green-600 hover:text-green-800 p-1 rounded hover:bg-green-50 transition-colors"
                          title="Save"
                        >
                          <Save size={16} />
                        </button>
                        <button
                          onClick={handleCancel}
                          className="text-gray-600 hover:text-gray-800 p-1 rounded hover:bg-gray-50 transition-colors"
                          title="Cancel"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex justify-center gap-2">
                        <button
                          onClick={() => handleEdit(record)}
                          className="text-blue-600 hover:text-blue-800 p-1 rounded hover:bg-blue-50 transition-colors"
                          title="Edit"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(record.id)}
                          className="text-red-600 hover:text-red-800 p-1 rounded hover:bg-red-50 transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
