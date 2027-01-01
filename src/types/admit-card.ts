/** An admit card post as /api/admit-cards returns it (fields from src/lib/models/AdmitCard.ts). */
export interface AdmitCard {
  _id: string;
  title: string;
  organization: string;
  description: string;
  category: string;
  location: string;
  status: string;
  applicationDeadline?: string;
  downloadAdmitcardLink?: string;
  createdAt: string;
}
