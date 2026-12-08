export type ComplaintStatus =
  | 'received' | 'preliminary_review' | 'info_requested' | 'under_investigation'
  | 'reviewed' | 'confirmed' | 'not_confirmed' | 'closed'

export const STATUS_ORDER: ComplaintStatus[] = [
  'received', 'preliminary_review', 'info_requested', 'under_investigation', 'reviewed', 'confirmed', 'not_confirmed', 'closed',
]

export const OPEN_STATUSES: ComplaintStatus[] = ['received', 'preliminary_review', 'info_requested', 'under_investigation', 'reviewed']

export type PrivacyLevel = 'confidential' | 'unnamed'
export type SourceType = 'witnessed' | 'heard' | 'assumption'
export type Occurrence = 'once' | 'repeated' | 'unknown'

export type Category = { id: string; code: string; title: string; description: string | null; icon: string; sort_order: number; is_active: boolean }
export type Faculty = { id: string; university_id: string; name: string; is_active: boolean }
export type Direction = { id: string; faculty_id: string; name: string; direction_code: string | null; is_active: boolean }
export type Group = { id: string; direction_id: string; group_name: string; course: number; education_type_id: string | null; is_active: boolean }
export type EducationForm = { id: string; name: string; sort_order: number; is_active: boolean }
export type University = { id: string; name: string; short_name: string | null; is_active: boolean }

export type Profile = {
  id: string; auth_user_id: string; first_name: string; last_name: string; patronymic: string | null
  phone: string | null; email: string; university_id: string | null; faculty_id: string | null
  direction_id: string | null; course: number | null; group_id: string | null; education_type_id: string | null
  account_status: 'active' | 'suspended'; locale: string; created_at: string
}

export type Access = { roles: string[]; permissions: string[]; aal: 'aal1' | 'aal2'; mfa_required: boolean; account_status: string | null; user_ref: string | null }

export type MyComplaintRow = {
  id: string; tracking_code: string; category_code: string; category_title: string; status: ComplaintStatus
  privacy_level: PrivacyLevel; created_at: string; updated_at: string
}

export type Attachment = { id: string; file_name: string; file_type: string; file_size: number; scan_status: 'pending' | 'clean' | 'rejected'; created_at: string }

export type MyComplaint = MyComplaintRow & {
  faculty_name: string | null; direction_name: string | null; subject: string | null; description: string
  incident_date: string | null; incident_location: string | null; occurrence: Occurrence; information_source_type: SourceType
  decision: 'confirmed' | 'not_confirmed' | null; decision_summary: string | null; resolved_at: string | null
  history: { status: ComplaintStatus; comment: string | null; created_at: string }[]
  messages: { id: string; sender_type: 'reporter' | 'staff'; message: string; created_at: string }[]
  attachments: Attachment[]
  identity_access_count: number
}

export type QuestionType = 'single' | 'multiple' | 'yes_no' | 'rating' | 'slider' | 'text' | 'scenario'

export type Survey = {
  id: string; title: string; description: string | null; cover_image: string | null; start_date: string | null; end_date: string | null
  status: 'draft' | 'active' | 'paused' | 'closed'; results_published: boolean; audience_faculty_id: string | null
  audience_course: number | null; is_demo: boolean; created_at: string
}

export type SurveyOption = { id: string; question_id: string; option_text: string; display_order: number; is_decline: boolean }
export type SurveyQuestion = {
  id: string; survey_id: string; question_text: string; help_text: string | null; question_type: QuestionType
  display_order: number; is_required: boolean; is_sensitive: boolean; analytics_key: string | null
  settings: { max_choices?: number; min?: number; max?: number; step?: number; min_label?: string; max_label?: string }
  survey_options?: SurveyOption[]
}

export type SurveyResults = {
  survey_id: string; title: string; status?: string; suppressed: boolean; small_sample?: boolean; min_group_size: number; total: number | null
  trend: { date: string; count: number }[]
  questions: {
    id: string; text: string; type: QuestionType; is_sensitive: boolean; settings: SurveyQuestion['settings']
    answered: number; declined: number; average: number | null; text_count: number
    options: { id: string; text: string; is_decline: boolean; count: number }[]
    distribution: { value: number; count: number }[] | null
  }[]
}

export type Answer = { question_id: string; option_ids?: string[]; value?: number; text?: string; declined?: boolean }

export type NewsItem = {
  id: string; title: string; slug: string; excerpt: string | null; content: string; cover_image: string | null
  category: string; author_name: string | null; status: string; published_at: string | null; is_demo: boolean; created_at: string
}

export type Article = {
  id: string; title: string; slug: string; summary: string | null; content: string; category: string
  content_type: 'article' | 'video' | 'infographic' | 'pdf' | 'interactive'; media_url: string | null; cover_image: string | null
  reading_minutes: number | null; sort_order: number; status: string; updated_at: string
}

export type Notification = {
  id: string; title: string; message: string; notification_type: 'survey' | 'complaint' | 'material' | 'news' | 'system'
  link: string | null; is_read: boolean; created_at: string
}

export type Faq = { id: string; question: string; answer: string; category: string; keywords: string[]; sort_order: number; is_active: boolean }
export type StaticPage = { slug: string; title: string; content: string; approval_status: 'draft' | 'approved'; approved_by: string | null; approved_at: string | null; updated_at: string }
