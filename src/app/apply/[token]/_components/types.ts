import type {
  CandidateStatus,
  DocumentType,
  DocumentVerificationStatus,
  SlotStatus,
} from "@prisma/client";
import type { KnockoutQuestion } from "@/lib/screening";

export type ApplyDocumentItem = {
  id: string;
  type: DocumentType;
  verificationStatus: DocumentVerificationStatus;
  isReadable: boolean | null;
  detectedType: string | null;
  typeMatches: boolean | null;
  expiryDate: string | null;
  isExpired: boolean | null;
  extractedData: {
    fullName?: string;
    idNumber?: string;
    domicile?: string;
    issuingAuthority?: string;
    classOrGrade?: string;
  } | null;
  aiFailureReason: string | null;
  verifiedAt: string | null;
};

export type ApplySlotItem = {
  id: string;
  startTime: string;
  endTime: string;
  locationOrLink: string | null;
  interviewerName: string | null;
  status?: SlotStatus;
  bookedAt?: string | null;
};

export type ApplyPayload = {
  token: string;
  candidate: {
    id: string;
    waPhone: string;
    waProfileName: string | null;
    fullName: string | null;
    domicile: string | null;
    status: CandidateStatus;
    rejectionReason: string | null;
    knockoutPassedAt: string | null;
  };
  agency: {
    name: string;
    waDisplayNumber: string;
  };
  project: {
    id: string;
    code: string;
    title: string;
    clientName: string | null;
    location: string | null;
    description: string | null;
    knockoutQuestions: KnockoutQuestion[];
    requiredDocuments: DocumentType[];
  };
  documents: ApplyDocumentItem[];
  interviewSlot: ApplySlotItem | null;
  availableSlots: ApplySlotItem[];
};
