import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import { Toaster } from 'sonner'
import { I18nProvider } from '@/i18n'
import { ThemeProvider, useTheme } from '@/hooks/useTheme'
import { AuthProvider } from '@/hooks/useAuth'
import { TooltipProvider } from '@/components/ui/overlay'
import { PageLoader, PublicLayout, StudentLayout } from '@/components/layout/Layouts'

const Home = lazy(() => import('@/pages/public/Home'))
const About = lazy(() => import('@/pages/public/About'))
const ReportLanding = lazy(() => import('@/pages/public/ReportLanding'))
const SurveysPublic = lazy(() => import('@/pages/public/SurveysPublic'))
const Library = lazy(() => import('@/pages/public/Library'))
const ArticlePage = lazy(() => import('@/pages/public/ArticlePage'))
const Statistics = lazy(() => import('@/pages/public/Statistics'))
const News = lazy(() => import('@/pages/public/News'))
const NewsDetail = lazy(() => import('@/pages/public/NewsDetail'))
const Faq = lazy(() => import('@/pages/public/Faq'))
const LegalPage = lazy(() => import('@/pages/public/LegalPage'))
const VerifyCertificate = lazy(() => import('@/pages/public/VerifyCertificate'))
const NotFound = lazy(() => import('@/pages/public/NotFound'))

const Login = lazy(() => import('@/pages/auth/Login'))
const Register = lazy(() => import('@/pages/auth/Register'))
const ForgotPassword = lazy(() => import('@/pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('@/pages/auth/ResetPassword'))
const AuthCallback = lazy(() => import('@/pages/auth/AuthCallback'))

const StudentDashboard = lazy(() => import('@/pages/student/Dashboard'))
const Profile = lazy(() => import('@/pages/student/Profile'))
const NewComplaint = lazy(() => import('@/pages/student/NewComplaint'))
const MyComplaints = lazy(() => import('@/pages/student/MyComplaints'))
const ComplaintDetail = lazy(() => import('@/pages/student/ComplaintDetail'))
const TrackComplaint = lazy(() => import('@/pages/student/TrackComplaint'))
const StudentSurveys = lazy(() => import('@/pages/student/Surveys'))
const SurveyTake = lazy(() => import('@/pages/student/SurveyTake'))
const Quiz = lazy(() => import('@/pages/student/Quiz'))
const Notifications = lazy(() => import('@/pages/student/Notifications'))
const PrivacySettings = lazy(() => import('@/pages/student/PrivacySettings'))
const Help = lazy(() => import('@/pages/student/Help'))

const AdminApp = lazy(() => import('@/pages/admin/AdminApp'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
})

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])
  return null
}

function ThemedToaster() {
  const { resolved } = useTheme()
  return <Toaster theme={resolved} position="top-center" richColors closeButton />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <MotionConfig reducedMotion="user">
              <TooltipProvider>
                <BrowserRouter>
                  <ScrollToTop />
                  <Suspense fallback={<PageLoader />}>
                    <Routes>
                      <Route path="/admin/*" element={<AdminApp />} />
                      <Route element={<PublicLayout />}>
                        <Route index element={<Home />} />
                        <Route path="loyiha-haqida" element={<About />} />
                        <Route path="murojaat" element={<ReportLanding />} />
                        <Route path="sorovnomalar" element={<SurveysPublic />} />
                        <Route path="akademik-halollik" element={<Library />} />
                        <Route path="akademik-halollik/:slug" element={<ArticlePage />} />
                        <Route path="statistika" element={<Statistics />} />
                        <Route path="yangiliklar" element={<News />} />
                        <Route path="yangiliklar/:slug" element={<NewsDetail />} />
                        <Route path="savollar" element={<Faq />} />
                        <Route path="sahifa/:slug" element={<LegalPage />} />
                        <Route path="sertifikat" element={<VerifyCertificate />} />
                        <Route path="sertifikat/:code" element={<VerifyCertificate />} />
                        <Route path="kirish" element={<Login />} />
                        <Route path="royxatdan-otish" element={<Register />} />
                        <Route path="parolni-unutdim" element={<ForgotPassword />} />
                        <Route path="parolni-tiklash" element={<ResetPassword />} />
                        <Route path="auth/callback" element={<AuthCallback />} />
                        <Route path="kabinet" element={<StudentLayout />}>
                          <Route index element={<StudentDashboard />} />
                          <Route path="profil" element={<Profile />} />
                          <Route path="murojaat/yangi" element={<NewComplaint />} />
                          <Route path="murojaatlar" element={<MyComplaints />} />
                          <Route path="murojaatlar/:id" element={<ComplaintDetail />} />
                          <Route path="kuzatish" element={<TrackComplaint />} />
                          <Route path="sorovnomalar" element={<StudentSurveys />} />
                          <Route path="sorovnomalar/:id" element={<SurveyTake />} />
                          <Route path="viktorina" element={<Quiz />} />
                          <Route path="bildirishnomalar" element={<Notifications />} />
                          <Route path="maxfiylik" element={<PrivacySettings />} />
                          <Route path="yordam" element={<Help />} />
                        </Route>
                        <Route path="*" element={<NotFound />} />
                      </Route>
                    </Routes>
                  </Suspense>
                  <ThemedToaster />
                </BrowserRouter>
              </TooltipProvider>
            </MotionConfig>
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
