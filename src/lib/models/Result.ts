import mongoose from 'mongoose';
import '../mongoose-config';

const ResultSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, "Please provide an title"],
    trim: true,
  },
  description: {
    type: String,
    required: [true, "Please provide a description"],
    trim: true,
  },

  organization: {
    type: String,
    required: [true, "Please provide an organization name"],
    trim: true,
  },
  resultDate: {
    type: Date,
    required: [true, "Please provide a result date"],
    validate: {
      validator: function (value: Date) {
        const now = new Date();
        return value instanceof Date && !isNaN(value.getTime()) && value <= now;
      },
      message: "Result date must be a valid date not in the future",
    },
  },
  category: {
    type: String,
    required: [true, "Please provide a result category"],
    enum: {
      values: ["government", "private", "education", "banking", "other"],
      message: "Category must be one of: government, private, education, banking, other",
    },
  },
  downloadLink: {
    type: String,
    required: false,
    validate: {
      validator: function (value: string) {
        if (!value) return true;
        return true;
      },
      message: "Download link can be a URL or plain text",
    },
  },
  downloadLink1: {
    type: String,
    required: false,
    validate: {
      validator: function (value: string) {
        if (!value) return true;
        return true;
      },
      message: "Download link 1 can be a URL or plain text",
    },
  },
  downloadLink2: {
    type: String,
    required: false,
    validate: {
      validator: function (value: string) {
        if (!value) return true;
        return true;
      },
      message: "Download link 2 can be a URL or plain text",
    },
  },
  downloadLink3: {
    type: String,
    required: false,
    validate: {
      validator: function (value: string) {
        if (!value) return true;
        return true;
      },
      message: "Download link 3 can be a URL or plain text",
    },
  },
  youtubeLink: {
    type: String,
    required: false,
    validate: {
      validator: function (value: string) {
        if (!value) return true; // Allow empty values
        return /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}/.test(value);
      },
      message: "Please provide a valid YouTube URL",
    },
  },
  officalwebsites: {
    type: [String],
    default: [],
    validate: {
      validator: function (arr: any[]) {
        if (!Array.isArray(arr)) return false;
        const urlRe = /^(https?):\/\/[^\s/$.?#].[^\s]*$/i;
        return arr.every((v) => typeof v === "string" && urlRe.test(v.trim()));
      },
      message: "Each official website must be a valid URL (http/https).",
    },
  },
  downloadnotificationresultlis: {
    type: [String],
    default: [],
  },
  status: {
    type: String,
    enum: ["draft", "published", "closed"],
    default: "draft",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
  // Optional SEO overrides. Empty = automatic title/description (detail-titles.ts).
  seoTitle: { type: String, required: false, trim: true, maxlength: [60, 'SEO title must be at most 60 characters'] },
  metaDescription: { type: String, required: false, trim: true, maxlength: [160, 'Meta description must be at most 160 characters'] },
  // Groups posts about one exam (notification, admit card, answer key, result, mock test), e.g. "ssc-chsl-2026".
  examKey: { type: String, required: false, trim: true, lowercase: true, index: true, match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Exam key must be a lowercase slug such as ssc-chsl-2026'] },
});

const existingResultModel = mongoose.models.Result as mongoose.Model<any> | undefined;

if (existingResultModel) {
  existingResultModel.schema.add({
    downloadLink1: ResultSchema.obj.downloadLink1,
    downloadLink2: ResultSchema.obj.downloadLink2,
    downloadLink3: ResultSchema.obj.downloadLink3,
    seoTitle: ResultSchema.obj.seoTitle,
    metaDescription: ResultSchema.obj.metaDescription,
    examKey: ResultSchema.obj.examKey,
  });
}

const Result = (existingResultModel || mongoose.model('Result', ResultSchema)) as mongoose.Model<any>;

export default Result;
