'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AdmitCard } from '@/types/admit-card';
import { adminFetch } from '@/lib/admin-fetch';

export default function AdminAdmitCardDetail() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const router = useRouter();
  const [admitCard, setAdmitCard] = useState<AdmitCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;

    const fetchAdmitCard = async () => {
      try {
        const response = await adminFetch(`/api/admit-cards/${id}`);
        if (!response.ok) {
          throw new Error('Failed to fetch admit card');
        }
        const data = await response.json();
        if (active) setAdmitCard(data.data);
      } catch {
        if (active) setError('Error fetching admit card details');
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchAdmitCard();
    return () => {
      active = false;
    };
  }, [id]);

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this admit card?')) return;

    try {
      const response = await adminFetch(`/api/admit-cards/${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete admit card');
      }

      router.push('/admin/content?tab=admit-cards');
    } catch {
      setError('Error deleting admit card');
    }
  };

  if (!id) return <div>Invalid parameters</div>;
  if (loading) return <div>Loading...</div>;
  if (error) return <div>{error}</div>;
  if (!admitCard) return <div>Admit Card not found</div>;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">{admitCard.title}</h1>
      <div className="bg-white shadow rounded-lg p-6">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <h2 className="text-gray-500">Organization</h2>
            <p>{admitCard.organization}</p>
          </div>
          <div>
            <h2 className="text-gray-500">Category</h2>
            <p>{admitCard.category}</p>
          </div>
          <div>
            <h2 className="text-gray-500">Exam / Last Date</h2>
            <p>{admitCard.applicationDeadline ? new Date(admitCard.applicationDeadline).toLocaleDateString() : '-'}</p>
          </div>
          <div>
            <h2 className="text-gray-500">Location</h2>
            <p>{admitCard.location}</p>
          </div>
          <div>
            <h2 className="text-gray-500">Status</h2>
            <p>{admitCard.status}</p>
          </div>
        </div>
        
        {admitCard.downloadAdmitcardLink && (
          <div className="mt-6">
            <h2 className="text-gray-500">Download Link</h2>
            <a
              href={admitCard.downloadAdmitcardLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:underline"
            >
              Download Admit Card
            </a>
          </div>
        )}

        <div className="mt-8 flex gap-4">
          <button
            onClick={() => router.push('/admin/content?tab=admit-cards')}
            className="bg-red-500 text-white px-4 py-2 rounded hover:bg-blue-600"
          >
            Edit
          </button>
          <button
            onClick={handleDelete}
            className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
