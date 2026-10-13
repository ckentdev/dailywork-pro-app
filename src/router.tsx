import { lazy, type ComponentType } from 'react'
import { createBrowserRouter, Navigate, useParams } from 'react-router-dom'
import { RequireAuth, RequireGuest } from '@/auth/guards'
import { AppShell } from '@/components/layout/AppShell'
import { AcceptInvitationPage } from '@/pages/auth/AcceptInvitationPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { OnboardingPage } from '@/pages/auth/OnboardingPage'
import { ForgotPasswordPage, ResetPasswordPage } from '@/pages/auth/PasswordPages'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { PrivacyPage, TermsPage } from '@/pages/legal/LegalPages'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { SharedDiagramPage } from '@/pages/diagrams/SharedDiagramPage'
import { SharedPresentationPage } from '@/pages/presentations/SharedPresentationPage'

function LegacyDiagramRedirect() {
  const { diagramId } = useParams()
  return <Navigate to={`/diagrams/drawio/${diagramId}`} replace />
}

/** Code-split a named page export. */
function page<K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) {
  const Component = lazy(() => loader().then((module) => ({ default: module[name] as ComponentType })))
  return <Component />
}

export const router = createBrowserRouter([
  {
    element: <RequireGuest />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
  },
  { path: '/privacy', element: <PrivacyPage /> },
  { path: '/terms', element: <TermsPage /> },
  { path: '/invitations/:token', element: <AcceptInvitationPage /> },
  { path: '/share/d/:token', element: <SharedDiagramPage /> },
  { path: '/share/p/:token', element: <SharedPresentationPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/onboarding', element: <OnboardingPage /> },
      {
        element: <AppShell />,
        children: [
          { index: true, element: page(() => import('@/pages/dashboard/DashboardPage'), 'DashboardPage') },
          { path: 'my-day', element: page(() => import('@/pages/my-day/MyDayPage'), 'MyDayPage') },
          { path: 'activity', element: page(() => import('@/pages/activity/ActivityPage'), 'ActivityPage') },
          { path: 'notifications', element: page(() => import('@/pages/notifications/NotificationsPage'), 'NotificationsPage') },

          { path: 'clients', element: page(() => import('@/pages/clients/ClientsPage'), 'ClientsPage') },
          { path: 'clients/contacts', element: page(() => import('@/pages/clients/ContactsPage'), 'ContactsPage') },
          { path: 'clients/:clientId', element: page(() => import('@/pages/clients/ClientDetailPage'), 'ClientDetailPage') },

          { path: 'projects', element: page(() => import('@/pages/projects/ProjectsPage'), 'ProjectsPage') },
          {
            path: 'projects/:projectId',
            element: page(() => import('@/pages/projects/ProjectLayout'), 'ProjectLayout'),
            children: [
              { index: true, element: page(() => import('@/pages/projects/ProjectOverview'), 'ProjectOverview') },
              { path: 'tasks', element: page(() => import('@/pages/projects/ProjectTasks'), 'ProjectTasks') },
              { path: 'board', element: page(() => import('@/pages/projects/ProjectBoard'), 'ProjectBoard') },
              { path: 'requirements', element: page(() => import('@/pages/requirements/RequirementsPage'), 'ProjectRequirements') },
              { path: 'requirements/:requirementId', element: page(() => import('@/pages/requirements/RequirementPage'), 'RequirementPage') },
              { path: 'issues', element: page(() => import('@/pages/issues/IssuesPage'), 'ProjectIssues') },
              { path: 'qa', element: page(() => import('@/pages/qa/QaPage'), 'ProjectQa') },
              { path: 'diagrams', element: <Navigate to="drawio" replace /> },
              { path: 'diagrams/drawio/:diagramId', element: page(() => import('@/pages/diagrams/DrawioStudioPage'), 'DrawioStudioPage') },
              { path: 'diagrams/drawio', element: page(() => import('@/pages/diagrams/DrawioStudioPage'), 'DrawioStudioPage') },
              { path: 'diagrams/whiteboard/:diagramId', element: page(() => import('@/pages/diagrams/WhiteboardStudioPage'), 'WhiteboardStudioPage') },
              { path: 'diagrams/whiteboard', element: page(() => import('@/pages/diagrams/WhiteboardStudioPage'), 'WhiteboardStudioPage') },
              { path: 'presentations', element: <Navigate to="canva" replace /> },
              { path: 'presentations/canva', element: page(() => import('@/pages/presentations/CanvaStudioPage'), 'CanvaStudioPage') },
              { path: 'presentations/figma', element: page(() => import('@/pages/presentations/FigmaStudioPage'), 'FigmaStudioPage') },
              { path: 'files', element: page(() => import('@/pages/files/FileManagerPage'), 'ProjectFiles') },
              { path: 'docs', element: page(() => import('@/pages/knowledge/KnowledgePage'), 'ProjectDocs') },
              { path: 'calendar', element: page(() => import('@/pages/calendar/CalendarPage'), 'ProjectCalendar') },
              { path: 'timeline', element: page(() => import('@/pages/projects/ProjectTimeline'), 'ProjectTimeline') },
              { path: 'repository', element: page(() => import('@/pages/projects/ProjectRepository'), 'ProjectRepository') },
              { path: 'releases', element: page(() => import('@/pages/releases/ReleasesPage'), 'ProjectReleases') },
              { path: 'deployments', element: page(() => import('@/pages/deployments/DeploymentsPage'), 'ProjectDeployments') },
              { path: 'modules', element: page(() => import('@/pages/projects/ProjectModules'), 'ProjectModules') },
              { path: 'members', element: page(() => import('@/pages/projects/ProjectMembers'), 'ProjectMembers') },
              { path: 'activity', element: page(() => import('@/pages/projects/ProjectActivity'), 'ProjectActivity') },
              { path: 'time', element: page(() => import('@/pages/projects/ProjectTime'), 'ProjectTime') },
              { path: 'billing', element: page(() => import('@/pages/projects/ProjectBilling'), 'ProjectBilling') },
              { path: 'tickets', element: page(() => import('@/pages/projects/ProjectTickets'), 'ProjectTickets') },
            ],
          },

          { path: 'tasks', element: page(() => import('@/pages/tasks/TasksPage'), 'TasksPage') },
          { path: 'tasks/:taskId', element: page(() => import('@/pages/tasks/TaskPage'), 'TaskPage') },

          { path: 'requirements', element: page(() => import('@/pages/requirements/RequirementsPage'), 'RequirementsPage') },
          { path: 'requirements/:requirementId', element: page(() => import('@/pages/requirements/RequirementPage'), 'RequirementPage') },
          { path: 'issues', element: page(() => import('@/pages/issues/IssuesPage'), 'IssuesPage') },
          { path: 'issues/:issueId', element: page(() => import('@/pages/issues/IssuePage'), 'IssuePage') },
          { path: 'qa', element: page(() => import('@/pages/qa/QaPage'), 'QaPage') },
          { path: 'qa/suites/:suiteId', element: page(() => import('@/pages/qa/TestSuitePage'), 'TestSuitePage') },
          { path: 'qa/runs/:runId', element: page(() => import('@/pages/qa/TestRunPage'), 'TestRunPage') },
          { path: 'diagrams', element: <Navigate to="/diagrams/drawio" replace /> },
          { path: 'diagrams/drawio/:diagramId', element: page(() => import('@/pages/diagrams/DrawioStudioPage'), 'DrawioStudioPage') },
          { path: 'diagrams/drawio', element: page(() => import('@/pages/diagrams/DrawioStudioPage'), 'DrawioStudioPage') },
          { path: 'diagrams/whiteboard/:diagramId', element: page(() => import('@/pages/diagrams/WhiteboardStudioPage'), 'WhiteboardStudioPage') },
          { path: 'diagrams/whiteboard', element: page(() => import('@/pages/diagrams/WhiteboardStudioPage'), 'WhiteboardStudioPage') },
          { path: 'diagrams/:diagramId', element: <LegacyDiagramRedirect /> },
          { path: 'presentations', element: <Navigate to="/presentations/canva" replace /> },
          { path: 'presentations/canva/callback', element: page(() => import('@/pages/presentations/CanvaCallbackPage'), 'CanvaCallbackPage') },
          { path: 'presentations/canva', element: page(() => import('@/pages/presentations/CanvaStudioPage'), 'CanvaStudioPage') },
          { path: 'presentations/canva/:presentationId', element: page(() => import('@/pages/presentations/PresentationEditorPage'), 'PresentationEditorPage') },
          { path: 'presentations/figma/callback', element: page(() => import('@/pages/presentations/FigmaCallbackPage'), 'FigmaCallbackPage') },
          { path: 'presentations/figma', element: page(() => import('@/pages/presentations/FigmaStudioPage'), 'FigmaStudioPage') },
          { path: 'files/*', element: page(() => import('@/pages/files/FileManagerPage'), 'FileManagerPage') },
          { path: 'library/accounts', element: page(() => import('@/pages/library/AccountsPage'), 'AccountsPage') },
          { path: 'library/api-keys', element: page(() => import('@/pages/library/AccountsPage'), 'ApiKeysPage') },
          { path: 'library/env', element: page(() => import('@/pages/library/AccountsPage'), 'EnvFilesPage') },
          { path: 'github/setup', element: page(() => import('@/pages/github/GithubSetupPage'), 'GithubSetupPage') },
          { path: 'knowledge', element: page(() => import('@/pages/knowledge/KnowledgePage'), 'KnowledgePage') },
          { path: 'knowledge/documents/:documentId', element: page(() => import('@/pages/knowledge/DocumentPage'), 'DocumentPage') },
          { path: 'knowledge/wiki/:pageId', element: page(() => import('@/pages/knowledge/PageView'), 'WikiView') },
          { path: 'knowledge/articles/:pageId', element: page(() => import('@/pages/knowledge/PageView'), 'ArticleView') },
          { path: 'calendar', element: page(() => import('@/pages/calendar/CalendarPage'), 'CalendarPage') },
          { path: 'messages', element: page(() => import('@/pages/messages/MessagesPage'), 'MessagesPage') },
          { path: 'messages/:conversationId', element: page(() => import('@/pages/messages/MessagesPage'), 'MessagesPage') },
          { path: 'follow-ups', element: page(() => import('@/pages/followups/FollowUpsPage'), 'FollowUpsPage') },
          { path: 'infrastructure', element: page(() => import('@/pages/infrastructure/InfrastructurePage'), 'InfrastructurePage') },
          { path: 'portal', element: page(() => import('@/pages/portal/PortalPage'), 'PortalPage') },
          { path: 'billing/overview', element: page(() => import('@/pages/billing/BusinessOverviewPage'), 'BusinessOverviewPage') },
          { path: 'billing/income', element: page(() => import('@/pages/billing/IncomePage'), 'IncomePage') },
          { path: 'billing/settings', element: page(() => import('@/pages/billing/BusinessSettingsPage'), 'BusinessSettingsPage') },
          { path: 'billing', element: page(() => import('@/pages/billing/BillingPage'), 'BillingPage') },
          { path: 'billing/templates', element: page(() => import('@/pages/billing/InvoiceTemplatesPage'), 'InvoiceTemplatesPage') },
          { path: 'billing/templates/proposals', element: page(() => import('@/pages/billing/DocumentTemplatesPage'), 'DocumentTemplatesPage') },
          { path: 'billing/templates/contracts', element: page(() => import('@/pages/billing/DocumentTemplatesPage'), 'DocumentTemplatesPage') },
          { path: 'billing/convert', element: page(() => import('@/pages/billing/CurrencyPage'), 'CurrencyPage') },
          { path: 'billing/quote', element: page(() => import('@/pages/billing/quotation/DashboardPage'), 'QuotationDashboardPage') },
          { path: 'billing/quote/calculator', element: page(() => import('@/pages/billing/QuotationPage'), 'QuotationPage') },
          { path: 'billing/quote/assistant', element: page(() => import('@/pages/billing/quotation/AssistantPage'), 'QuotationAssistantPage') },
          { path: 'billing/quote/lifecycle', element: page(() => import('@/pages/billing/quotation/LifecyclePage'), 'QuotationLifecyclePage') },
          { path: 'billing/quote/lifecycle/:quotationId', element: page(() => import('@/pages/billing/quotation/LifecyclePage'), 'QuotationLifecyclePage') },
          { path: 'billing/quote/wiki', element: page(() => import('@/pages/billing/quotation/WikiPage'), 'QuotationWikiPage') },
          { path: 'billing/quote/wiki/:slug', element: page(() => import('@/pages/billing/quotation/WikiPage'), 'QuotationWikiPage') },
          { path: 'billing/quote/saved', element: page(() => import('@/pages/billing/quotation/SavedPage'), 'QuotationSavedPage') },
          { path: 'billing/quote/settings', element: page(() => import('@/pages/billing/quotation/SettingsPage'), 'QuotationSettingsPage') },
          { path: 'billing/invoices/:invoiceId', element: page(() => import('@/pages/billing/InvoicePage'), 'InvoicePage') },
          { path: 'billing/proposals/:proposalId', element: page(() => import('@/pages/billing/DocumentPage'), 'ProposalDocumentPage') },
          { path: 'billing/contracts/:contractId', element: page(() => import('@/pages/billing/DocumentPage'), 'ContractDocumentPage') },
          { path: 'maintenance', element: page(() => import('@/pages/maintenance/MaintenancePage'), 'MaintenancePage') },
          { path: 'tickets', element: page(() => import('@/pages/tickets/TicketsPage'), 'TicketsPage') },
          { path: 'tickets/:ticketId', element: page(() => import('@/pages/tickets/TicketPage'), 'TicketPage') },
          { path: 'releases', element: page(() => import('@/pages/releases/ReleasesPage'), 'ReleasesPage') },
          { path: 'releases/:releaseId', element: page(() => import('@/pages/releases/ReleasePage'), 'ReleasePage') },
          { path: 'deployments', element: page(() => import('@/pages/deployments/DeploymentsPage'), 'DeploymentsPage') },
          { path: 'deployments/:deploymentId', element: page(() => import('@/pages/deployments/DeploymentPage'), 'DeploymentPage') },

          { path: 'time', element: page(() => import('@/pages/time/TimeTrackerPage'), 'TimeTrackerPage') },
          { path: 'time/timesheets', element: page(() => import('@/pages/time/TimesheetsPage'), 'TimesheetsPage') },
          { path: 'time/reports', element: page(() => import('@/pages/time/TimeReportsPage'), 'TimeReportsPage') },
          { path: 'agents', element: page(() => import('@/pages/agents/AgentsPage'), 'AgentsPage') },
          { path: 'automations', element: page(() => import('@/pages/automations/AutomationsPage'), 'AutomationsPage') },
          { path: 'reports', element: page(() => import('@/pages/reports/ReportsPage'), 'ReportsPage') },
          { path: 'workload', element: page(() => import('@/pages/workload/WorkloadPage'), 'WorkloadPage') },
          { path: 'people/:userId', element: page(() => import('@/pages/people/PersonPage'), 'PersonPage') },

          { path: 'admin', element: page(() => import('@/pages/admin/AdminOverviewPage'), 'AdminOverviewPage') },
          { path: 'admin/users', element: page(() => import('@/pages/admin/UsersPage'), 'UsersPage') },
          { path: 'admin/invitations', element: page(() => import('@/pages/admin/InvitationsPage'), 'InvitationsPage') },
          { path: 'admin/teams', element: page(() => import('@/pages/admin/TeamsPage'), 'TeamsPage') },
          { path: 'admin/roles', element: page(() => import('@/pages/admin/RolesPage'), 'RolesPage') },
          { path: 'admin/audit', element: page(() => import('@/pages/admin/AuditLogPage'), 'AuditLogPage') },
          { path: 'admin/integrations', element: page(() => import('@/pages/admin/IntegrationsPage'), 'IntegrationsPage') },
          { path: 'admin/settings', element: page(() => import('@/pages/admin/OrganizationSettingsPage'), 'OrganizationSettingsPage') },

          {
            path: 'settings',
            element: page(() => import('@/pages/settings/SettingsLayout'), 'SettingsLayout'),
            children: [
              { path: 'profile', element: page(() => import('@/pages/settings/ProfileSettings'), 'ProfileSettings') },
              { path: 'security', element: page(() => import('@/pages/settings/SecuritySettings'), 'SecuritySettings') },
              { path: 'availability', element: page(() => import('@/pages/settings/AvailabilitySettings'), 'AvailabilitySettings') },
              { path: 'notifications', element: page(() => import('@/pages/settings/NotificationSettings'), 'NotificationSettings') },
            ],
          },

          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
