

'use client'

import { useEffect, useState } from 'react';
import { ContentListControls, useContentList } from './ContentListControls';
import { adminDateLabel } from '@/lib/admin-dates';
import { Button } from '@/components/ui/button';
import SendPushButton from './SendPushButton';
import ResultForm from './ResultForm';
import { adminFetch } from '@/lib/admin-fetch';

interface Result {
  seoTitle?: string;
  metaDescription?: string;
  examKey?: string;
  _id: string;
  title: string;
  organization: string;
  resultDate: string;
  category: string;
  downloadLink1?: string;
  downloadLink2?: string;
  downloadLink3?: string;
  youtubeLink?: string;
  status: string;
  createdAt: string;
  description: string;
  officalwebsites?: string[];
  downloadnotificationresultlis?: string[];
}

interface ResultFormData {
  seoTitle?: string;
  metaDescription?: string;
  examKey?: string;
  title: string;
  organization: string;
  resultDate: string;
  category: string;
  downloadLink1: string;
  downloadLink2: string;
  downloadLink3: string;
  youtubeLink: string;
  status: string;
  description: string;
  officalwebsites: string;
  downloadnotificationresultlis: string;
}

export default function ResultList() {
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingResult, setEditingResult] = useState<{ id: string; data: ResultFormData } | null>(null);

  useEffect(() => {
    fetchResults();
    
  }, []);

  const fetchResults = async () => {
    try {
      setError(null);
      const response = await adminFetch('/api/results?status=all');
      if (response.ok) {
        const data = await response.json();
        // Sort results in descending order based on createdAt
        const sortedResults = data.data.sort((a: Result, b: Result) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setResults(sortedResults);
      } else {
        const errorData = await response.json().catch(() => ({}));
        setError(errorData.message || 'Failed to fetch results');
      }
    } catch (err) {
      console.error('Failed to fetch results:', err);
      setError('Error loading results. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async (result: Result) => {
    // Convert officalwebsites array to comma-separated string for the form
    const resultForForm: ResultFormData = {
      title: result.title,
      organization: result.organization,
      resultDate: result.resultDate,
      category: result.category,
      downloadLink1: result.downloadLink1 || '',
      downloadLink2: result.downloadLink2 || '',
      downloadLink3: result.downloadLink3 || '',
      youtubeLink: result.youtubeLink || '',
      status: result.status,
      description: result.description,
      officalwebsites: result.officalwebsites ? result.officalwebsites.join(', ') : '',
      downloadnotificationresultlis: result.downloadnotificationresultlis ? result.downloadnotificationresultlis.join(', ') : '',
      seoTitle: result.seoTitle || '',
      metaDescription: result.metaDescription || '',
      examKey: result.examKey || '',
    };
    setEditingResult({ id: result._id, data: resultForForm });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdate = async (data: ResultFormData) => {
    if (!editingResult) return;

    try {
      const response = await adminFetch(`/api/results/${editingResult.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });

      if (response.ok) {
        const updatedResult = await response.json();
        setResults(results.map(result =>
          result._id === editingResult.id ? { ...result, ...updatedResult.data } : result
        ));
        setEditingResult(null);
        alert('Result updated successfully');
      } else {
        alert('Failed to update result');
      }
    } catch (error) {
      console.error('Error updating result:', error);
      alert('Error updating result');
    }
  };

  const handleDelete = async (resultId: string) => {
    if (!confirm('Are you sure you want to delete this result?')) return;
    
    try {
      const response = await adminFetch(`/api/results/${resultId}`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        setResults(results.filter(result => result._id !== resultId));
        alert('Result deleted successfully');
      } else {
        alert('Failed to delete result');
      }
    } catch (error) {
      console.error('Error deleting result:', error);
      alert('Error deleting result');
    }
  };

  const list = useContentList(results);

  if (loading) {
    return <div className="text-center">Loading...</div>;
  }

  if (error) {
    return (
      <div className="bg-white  rounded-lg shadow-lg p-6">
        <p role="alert">{error}</p>
        <Button onClick={() => { setLoading(true); void fetchResults(); }}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="bg-white  rounded-lg shadow-lg p-6">
      <h2 className="text-2xl font-semibold mb-6">Posted Results</h2>
      <ContentListControls list={list} />
      <div className="space-y-4">
        {list.rows.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400 text-center">No matching posts found</p>
        ) : (
          list.rows.map((result) => (
            <div
              key={result._id}
              className="border rounded-lg p-4 hover:shadow-md transition-shadow"
            >
              <h3 className="text-lg font-semibold">{result.title}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {result.organization} • {result.category}
              </p>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {result.description}
              </p>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  Result date: {adminDateLabel(result.resultDate)}
                </span>
                <span
                  className={`px-2 py-1 rounded-full text-xs ${result.status === 'published' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}
                >
                  {result.status}
                </span>
              </div>
              <div className="mt-3 flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-red-600 hover:text-red-700"
                  onClick={() => handleEdit(result)}
                >
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-red-600 hover:text-red-700"
                  onClick={() => handleDelete(result._id)}
                >
                  Delete
                </Button>
                <SendPushButton type="results" id={result._id} status={result.status} />
              </div>
            </div>
          ))
        )}
      </div>

      {editingResult && (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-50 overflow-y-auto flex items-start justify-center p-4">
          <div className="bg-white rounded-lg w-full max-w-2xl">
            <ResultForm
              initialData={editingResult.data}
              onSubmit={handleUpdate}
              onCancel={() => setEditingResult(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}