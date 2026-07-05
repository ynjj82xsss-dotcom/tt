export interface Attachment {
  name: string;
  type: string;
  size: number;
  base64: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  thinking?: string;
  timestamp: number;
  isError?: boolean;
  attachments?: Attachment[];
  isPersonalizationUpdate?: boolean;
  personalProfileText?: string;
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
  isIncognito?: boolean;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string;
  personalProfile?: string;
  createdAt: number;
}

export interface Skill {
  id: string;
  userId: string;
  name: string;
  description: string;
  prompt: string;
  createdAt: number;
}
