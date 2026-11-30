import { getSupabaseAccessToken } from '../../services/clerkToken.js';
import {DocumentSections,DocumentSectionControl,DocumentTagFilter} from '../documents/DocumentSections.jsx';
import {DocumentFileActions} from '../documents/DocumentFileActions.jsx';
import {filterDocuments,documentTagsLabel} from '../documents/documentSections.js';
import {JobPermitRegister} from '../electrical-inspections/JobPermitRegister.jsx';
import {AttachedEstimates} from '../estimates/AttachedEstimates.jsx';
import { ContractAdjustmentTools } from './ContractAdjustmentTools.jsx';
import { ContractCloseoutReadiness } from './ContractCloseoutReadiness.jsx';
import { filterAdjustments } from './contractAdjustments.js';
import { useAuth, useUser } from '@clerk/clerk-react';
import { archiveFailedDocument } from '../documents/documentUploadCleanup.js';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BriefcaseBusiness,
  ClipboardList,
  History,
  ListChecks,
  PackageCheck,
  Plus,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { buildFinancialImportPreview } from './jobFinancialImport.mjs';
import { PrimarySidebar } from '../../components/layout/PrimarySidebar.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { ArchivedDocuments, DocumentEditControl } from '../documents/DocumentMaintenance.jsx';
import { RecordHeader } from '../../components/ui/RecordHeader.jsx';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { SummaryCard } from '../../components/ui/SummaryCard.jsx';
import { Toolbar } from '../../components/ui/Toolbar.jsx';
import { WorkspaceHeader } from '../../components/ui/WorkspaceHeader.jsx';
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs.jsx';
import { JOB_DOCUMENT_CATEGORIES, documentCategoryLabel } from '../documents/documentCategories.js';
import { ChangeOrderWorkspace } from './ChangeOrderWorkspace.jsx';
import { GuidedChangeOrder } from '../silas/GuidedChangeOrder.jsx';
import { ServiceCallsWorkspace } from '../service-calls/ServiceCallsWorkspace.jsx';
import { BillingActions } from './BillingActions.jsx';
import { JobForecastPanel } from './JobForecastPanel.jsx';
import { FinancialsPreview } from './FinancialsPreview.jsx';
import { FinancialsV2 } from './FinancialsV2.jsx';
import { FinancialsLanding } from './FinancialsLanding.jsx';
import { approvedContractChanges, financialContractSummary } from './financialsLanding.js';
import { FinancialExportDialog } from './FinancialExportDialog.jsx';
import { FinancialLineDivisionPicker } from './FinancialLineDivisionPicker.jsx';
import { JobFinancialProposalQueue } from './JobFinancialProposalQueue.jsx';
import { SovBuilder } from './SovBuilder.jsx';
import { CurrentBudgetCell } from './CurrentBudgetCell.jsx';
import { JobResponsibilities } from './JobResponsibilities.jsx';
import { effectiveCurrentBudget, hasCurrentBudgetOverride } from './currentBudget.js';
import { classifyBudgetHealth } from './budgetHealth.js';
import { signedBudgetBalance, budgetBalanceClass } from './budgetBalance.js';
import { PROJECT_DIVISION_NAMES, financialDivisionName, financialDivisionLabel, financialLineDescription } from './financialDivisionLabels.js';
import {mergeFinancialNames,resolvedDivisionLabel,resolvedDivisionName} from './financialNames.js';
import {FinancialNameOverride} from './FinancialNameOverride.jsx';
import {RecordEditMenu} from '../../components/ui/RecordEditMenu.jsx';
import {FinancialDivisionSection} from './FinancialDivisionSection.jsx';
import {createFinancialDivisionResolver,groupFinancialDivisions,validateFinancialDivisionEntry} from './financialDivisionGroups.js';
import { requiresAuditReason, hasReasonCoverage } from '../../services/auditPolicy.js';
import { createSupabaseClient } from '../../services/supabaseClient.js';
import { uiElementAttributes } from '../../config/uiTerminology.js';
import { JOB_DIRECTORY_SECTIONS, jobNumberWithAddress, jobRecordFromPath, jobRecordUrl, jobRouteKey, resolveJobRecordId, jobDirectorySectionFromSearch, jobDirectorySectionUrl, jobDirectoryTitle } from './jobsNavigation.js';

const EMPTY_JOBS = Object.freeze([]);
const DOCUMENT_BUCKET = 'northgate-files';
const DEFAULT_DOCUMENT_CATEGORY = 'contracts';
const DEFAULT_UPLOAD_STATE = Object.freeze({
  category: DEFAULT_DOCUMENT_CATEGORY,
  section: '',
  description: '',
  file: null,
  isUploading: false,
  error: null,
  success: '',
});
const DEFAULT_BUYOUT_QUOTE_UPLOAD = Object.freeze({
  buyoutLine: null,
  file: null,
  note: '',
  isUploading: false,
  error: null,
  success: '',
});
const DEFAULT_JOB_FORM = Object.freeze({
  division: '',
  sub_divisions: [],
  job_number: '',
  jobNumberAutofilled: false,
  name: '',
  status: 'active',
  job_type: 'job',
  service_call_number: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  postal_code: '',
  description: '',
  notes: '',
  isSaving: false,
  error: null,
  success: '',
});
const EMPTY_BUYOUT_LINES = Object.freeze([]);
const BUYOUT_STATUS_OPTIONS = ['pending', 'ordered', 'received', 'cancelled'];
const VENDOR_QUOTE_STATUS_OPTIONS = ['draft', 'requested', 'quoted', 'declined'];
const EMPTY_BUYOUT_VENDOR_QUOTES = Object.freeze([]);
const DEFAULT_BUYOUT_FORM = Object.freeze({
  id: '',
  item_description: '',
  quantity_needed: '1',
  status: 'pending',
  vendor_note: '',
  budget_amount: '',
  initial_value: '',
  actual_value: '',
  initial_lead_time_days: '',
  actual_lead_time_days: '',
  note: '',
  isSaving: false,
  error: null,
  success: '',
});
const DEFAULT_VENDOR_QUOTE_FORM = Object.freeze({
  id: '',
  buyout_line_id: '',
  vendor_name: '',
  contact_name: '',
  contact_email: '',
  request_status: 'draft',
  quote_number: '',
  quoted_amount: '',
  original_lead_time_days: '',
  current_lead_time_days: '',
  valid_until: '',
  document_id: '',
  note: '',
  isSaving: false,
  error: null,
  success: '',
});
const EMPTY_BUDGET_LINES = Object.freeze([]);
const EMPTY_REVENUE_LINES = Object.freeze([]);
const EMPTY_CHANGE_ORDERS = Object.freeze([]);
const DEFAULT_CHANGE_ORDER_FORM = Object.freeze({
  id: '',
  co_number: '',
  title: '',
  description: '',
  budget_division_key: '',
  project_division_id: '',
  budget_line_id: '',
  allocations: [],
  price_amount: '',
  cost_amount: '',
  status: 'proposed',
  reason: '',
  document_description: '',
  document_file: null,
  isSaving: false,
});
const BUDGET_CATEGORY_OPTIONS = ['material', 'labor', 'subcontractor', 'equipment', 'permit', 'ohp_fee', 'other'];
const DEFAULT_BUDGET_FORM = Object.freeze({
  id: '',
  project_division_id: '',
  division_context: null,
  project_division: null,
  category: 'material',
  is_protected_financial: false,
  cost_code: '',
  description: '',
  budget_amount: '',
  is_job_only_custom: false,
  current_budget_override_amount: '',
  budget_change_amount: '',
  actual_cost_amount: '',
  committed_cost_amount: '',
  forecast_to_complete_amount: '',
  forecast_final_amount: '',
  forecast_final_overridden: false,
  schedule_of_values_amount: '',
  note: '',
  change_reason: '',
  isSaving: false,
  error: null,
  success: '',
});
const DEFAULT_BUDGET_IMPORT = Object.freeze({
  file: null,
  preview: null,
  selectedCodes: [],
  granularity: 'all',
  fields: { estimate: false, actual: true, revenue: false },
  uploadedDocument: null,
  reason: '',
  isParsing: false,
  isImporting: false,
  error: null,
  success: '',
});
const DEFAULT_BUDGET_BULK_INPUT = Object.freeze({
  text: '',
  reason: '',
  isSaving: false,
  error: null,
  success: '',
});
const DEFAULT_REVENUE_FORM = Object.freeze({
  id: '',
  expected_updated_at: '',
  sov_line: '',
  is_protected_financial: false,
  description: '',
  scheduled_value_amount: '',
  approved_change_amount: '',
  billed_to_date_amount: '',
  note: '',
  change_reason: '',
  isSaving: false,
  error: null,
  success: '',
});
const EMPTY_SCHEDULE_ITEMS = Object.freeze([]);
const SCHEDULE_STATUS_OPTIONS = ['pending', 'in_progress', 'complete', 'delayed'];
const DEFAULT_SCHEDULE_FORM = Object.freeze({
  id: '',
  title: '',
  description: '',
  target_date: '',
  initial_start_date: '',
  actual_start_date: '',
  initial_completion_date: '',
  actual_completion_date: '',
  duration_days: '',
  dependencies: '',
  status: 'pending',
  sort_order: '',
  note: '',
  isSaving: false,
  error: null,
  success: '',
});
const EMPTY_JOB_TRANSACTIONS = Object.freeze([]);
const EMPTY_JOB_HISTORY = Object.freeze([]);

const JOB_SELECT_FIELDS = [
  'id',
  'division',
  'created_at',
  'updated_at',
  'archived_at',
  'archived_by',
  'archive_reason',
  'job_number',
  'name',
  'status',
  'billing_fee_presentation',
  'description',
  'notes',
  'address_line1',
  'address_line2',
  'city',
  'state',
  'postal_code',
  'job_type',
  'service_call_number',
  'created_by',
  'project_division:job_budget_divisions(id, code, name, sort_order)',
  'sub_divisions:job_sub_divisions(id, division)',
].join(', ');

const JOB_DOCUMENT_SELECT_FIELDS = [
  'id',
  'created_at',
  'updated_at',
  'archived_at',
  'archived_by',
  'archive_reason',
  'owner_type',
  'owner_id',
  'division',
  'storage_path',
  'document_type',
  'document_section',
  'department_tags',
  'custom_tags',
  'organization_version',
  'file_name',
  'description',
  'file_size_bytes',
  'mime_type',
  'created_by',
  'change_order_id',
].join(', ');

const JOB_BUYOUT_SELECT_FIELDS = [
  'id',
  'job_id',
  'division',
  'created_at',
  'updated_at',
  'archived_at',
  'archived_by',
  'archive_reason',
  'item_description',
  'quantity_needed',
  'quantity_ordered',
  'status',
  'vendor_note',
  'lead_time_note',
  'budget_amount',
  'initial_value',
  'actual_value',
  'initial_lead_time_days',
  'actual_lead_time_days',
  'note',
  'created_by',
].join(', ');

const JOB_BUDGET_SELECT_FIELDS = [
  'id',
  'job_id',
  'division',
  'created_at',
  'updated_at',
  'archived_at',
  'archived_by',
  'archive_reason',
  'category',
  'is_protected_financial',
  'cost_code',
  'description',
  'budget_amount',
  'current_budget_override_amount',
  'budget_change_amount',
  'actual_cost_amount',
  'committed_cost_amount',
  'forecast_to_complete_amount',
  'forecast_final_amount',
  'schedule_of_values_amount',
  'project_division_id',
  'project_division:job_budget_divisions(id, code, name, sort_order, archived_at)',
  'note',
  'created_by',
].join(', ');

const JOB_REVENUE_SELECT_FIELDS = [
  'id',
  'job_id',
  'division',
  'created_at',
  'updated_at',
  'archived_at',
  'archived_by',
  'archive_reason',
  'is_protected_financial',
  'sov_line',
  'description',
  'scheduled_value_amount',
  'approved_change_amount',
  'billed_to_date_amount',
  'source_original_budget_amount',
  'allocated_fee_amount',
  'source_project_division_id',
  'source_project_division:job_budget_divisions!job_revenue_lines_source_project_division_id_fkey(id, code, name, sort_order)',
  'note',
  'created_by',
].join(', ');

const JOB_CHANGE_ORDER_SELECT_FIELDS = [
  'record_type',
  'overall_markup_percent',
  'id',
  'job_id',
  'division',
  'co_number',
  'title',
  'description',
  'change_order_date',
  'internal_notes',
  'guided_state',
  'price_amount',
  'cost_amount',
  'project_division_id',
  'budget_line_id',
  'status',
  'submitted_by',
  'submitted_at',
  'exported_at',
  'exported_by',
  'verified_by',
  'verification_name',
  'verified_at',
  'certification_state',
  'signed_document_id',
  'created_by',
  'updated_by',
  'revision_of_id',
  'revision_number',
  'approved_by',
  'approved_at',
  'decision_name',
  'decision_certification_state',
  'denied_by',
  'denied_at',
  'denial_reason',
  'voided_by',
  'voided_at',
  'void_reason',
  'rejected_by',
  'rejected_at',
  'created_at',
  'updated_at',
  'change_order_allocations(id, project_division_id, budget_line_id, amount)',
  'archived_at',
].join(', ');

const JOB_SCHEDULE_SELECT_FIELDS = [
  'id',
  'job_id',
  'division',
  'created_at',
  'updated_at',
  'archived_at',
  'archived_by',
  'archive_reason',
  'title',
  'description',
  'target_date',
  'initial_start_date',
  'actual_start_date',
  'initial_completion_date',
  'actual_completion_date',
  'duration_days',
  'dependencies',
  'status',
  'sort_order',
  'note',
  'created_by',
].join(', ');

const JOB_TRANSACTION_SELECT_FIELDS = [
  'transaction_item_id',
  'transaction_id',
  'occurred_at',
  'transaction_created_at',
  'division',
  'job_id',
  'item_id',
  'material_code',
  'item_name',
  'unit_of_measure',
  'quantity',
  'transaction_type',
  'source_bin_id',
  'source_bin_code',
  'source_bin_label',
  'source_location_label',
  'performed_by',
  'performed_by_user_id',
  'note',
  'ledger_sequence',
].join(', ');

const JOB_HISTORY_COLUMNS = [
  { key: 'created_at', header: 'When', render: (row) => formatDateTime(row.created_at) },
  { key: 'table_name', header: 'Area', render: (row) => formatJobHistoryArea(row.table_name) },
  { key: 'action', header: 'Action', render: (row) => formatJobHistoryAction(row.action) },
  { key: 'user_name', header: 'User', fallback: '-' },
  { key: 'changed_fields', header: 'Changed fields', render: (row) => formatChangedFields(row.changed_fields) },
  { key: 'note', header: 'Note', fallback: '-' },
];

const JOB_STATUS_OPTIONS = ['active', 'on_hold', 'complete', 'cancelled'];

const JOB_VIEW_ICONS = { active: BriefcaseBusiness, on_hold: ClipboardList, complete: PackageCheck, cancelled: Archive, all: ListChecks };
const JOB_VIEWS = JOB_DIRECTORY_SECTIONS.map(view => ({ ...view, icon: JOB_VIEW_ICONS[view.key] }));

const RESERVED_TABS = Object.freeze({
  materials: {
    eyebrow: 'Material List',
    title: 'Materials are not available yet',
    description: 'This job does not yet have a material list.',
  },
  buyout: {
    eyebrow: 'Buyout',
    title: 'Buyout planning checklist is live',
    description: 'Buyout rows track budget, value, lead-time, and checklist status. Purchase orders, vendors, and accounting automation remain separate.',
  },
  transactions: {
    eyebrow: 'Transactions',
    title: 'Transactions are available as read-only history',
    description: 'This is a read-only log of material coded to this job through Inventory Checkout.',
  },
  financials: {
    eyebrow: 'Financials',
    title: 'Financials are available when permitted',
    description: 'The live Financials tab reads server-filtered project financials. Accounting exports, invoices, purchase orders, and external accounting sync remain separate.',
  },
  documents: {
    eyebrow: 'Documents',
    title: 'Job document checklist is live',
    description: 'Documents are attached to the job record and visible to users who can view the job. Archive RLS cleanup remains deferred.',
  },
  schedule: {
    eyebrow: 'Schedule',
    title: 'Schedule is available for key milestones',
    description: 'Schedule tracks key milestones and tasks for this job. It does not sync with a calendar or manage dependencies between items.',
  },
});

function formatStatus(value) {
  switch (value) {
    case 'on_hold':
      return 'On Hold';
    case 'complete':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'active':
      return 'Active';
    default:
      return value || '-';
  }
}

function formatBuyoutStatus(value) {
  switch (value) {
    case 'ordered':
      return 'Ordered';
    case 'received':
      return 'Received';
    case 'cancelled':
      return 'Cancelled';
    case 'pending':
      return 'Pending';
    default:
      return value || '-';
  }
}

function formatBudgetCategory(value) {
  switch (value) {
    case 'material':
      return 'Material';
    case 'labor':
      return 'Labor';
    case 'subcontractor':
      return 'Subcontractor';
    case 'equipment':
      return 'Equipment';
    case 'permit':
      return 'Permit';
    case 'ohp_fee':
      return 'OH&P / Fee';
    case 'other':
      return 'Other';
    default:
      return value || '-';
  }
}

function formatScheduleStatus(value) {
  switch (value) {
    case 'in_progress':
      return 'In Progress';
    case 'complete':
      return 'Complete';
    case 'delayed':
      return 'Delayed';
    case 'pending':
      return 'Pending';
    default:
      return value || '-';
  }
}

function formatTransactionType(value) {
  switch (value) {
    case 'assign_to_job':
      return 'Assign to Job';
    case 'remove_stock':
      return 'Remove Stock';
    case 'return_from_job':
      return 'Return from Job';
    case 'physical_count_correction':
      return 'Physical Count';
    case 'assign_to_vehicle':
      return 'Assign to Vehicle';
    case 'vendor_return':
      return 'Vendor Return';
    case 'scrap':
      return 'Scrap';
    default:
      return value ? value.replaceAll('_', ' ') : '-';
  }
}

function formatJobHistoryArea(value) {
  switch (value) {
    case 'jobs':
      return 'Job';
    case 'job_buyout_lines':
      return 'Buyout';
    case 'job_budget_lines':
      return 'Financials';
    case 'job_schedule_items':
      return 'Schedule';
    case 'documents':
      return 'Documents';
    default:
      return value ? value.replaceAll('_', ' ') : '-';
  }
}

function formatJobHistoryAction(value) {
  switch (value) {
    case 'create':
      return 'Created';
    case 'update':
      return 'Updated';
    case 'archive':
      return 'Archived';
    case 'delete':
      return 'Deleted';
    case 'restore':
      return 'Restored';
    case 'import':
      return 'Imported';
    default:
      return value ? value.replaceAll('_', ' ') : '-';
  }
}

function formatChangedField(value) {
  switch (value) {
    case 'job_id':
    case 'id':
      return '';
    case 'item_description':
      return 'item';
    case 'budget_amount':
      return 'original budget';
    case 'budget_change_amount':
      return 'change orders';
    case 'actual_cost_amount':
      return 'actual';
    case 'committed_cost_amount':
      return 'committed';
    case 'forecast_to_complete_amount':
      return 'forecast this month';
    case 'forecast_final_amount':
      return 'completion forecast';
    case 'archive_reason':
      return 'archive reason';
    case 'archived_at':
      return 'archived date';
    case 'archived_by':
      return 'archived by';
    case 'target_date':
      return 'target date';
    case 'initial_start_date':
      return 'initial start';
    case 'actual_start_date':
      return 'actual start';
    case 'initial_completion_date':
      return 'initial finish';
    case 'actual_completion_date':
      return 'actual finish';
    case 'duration_days':
      return 'duration';
    case 'sort_order':
      return 'order';
    case 'owner_id':
    case 'owner_type':
      return '';
    case 'document_type':
      return 'category';
    case 'file_name':
      return 'file name';
    default:
      return value ? value.replaceAll('_', ' ') : '';
  }
}

function formatChangedFields(fields) {
  if (!Array.isArray(fields) || fields.length === 0) return '-';
  const formatted = fields
    .map(formatChangedField)
    .filter(Boolean);
  return formatted.length ? formatted.join(', ') : '-';
}

function formatJobType(value) {
  return value === 'service_call' ? 'Service Call' : 'Job';
}

function formatDateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function parseDateOnly(value) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateOnlyString(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function daysBetween(start, end) {
  if (!start || !end) return 0;
  const startDate = new Date(start);
  const endDate = new Date(end);
  startDate.setHours(0, 0, 0, 0);
  endDate.setHours(0, 0, 0, 0);
  return Math.round((endDate.getTime() - startDate.getTime()) / 86400000);
}

function jobLabel(job) {
  return job?.job_number ? `${job.job_number} - ${job.name}` : job?.name || 'Unnamed job';
}

function buildAddress(job) {
  return [
    job?.address_line1,
    job?.address_line2,
    [job?.city, job?.state, job?.postal_code].filter(Boolean).join(', '),
  ].filter(Boolean).join(' | ') || 'No address recorded';
}

function jobSearchText(job) {
  return [
    job.job_number,
    job.name,
    job.status,
    job.division,
    job.description,
    job.notes,
    job.address_line1,
    job.address_line2,
    job.city,
    job.state,
    job.postal_code,
    job.service_call_number,
  ].filter(Boolean).join(' ').toLowerCase();
}

function canEditDivisionWithPermission(permissions, rowDivision, permissionKey) {
  if (permissions?.[permissionKey] !== true || !rowDivision) return false;
  if (['Developer', 'Director', 'Manager'].includes(permissions?.role)) return true;
  return permissions?.division === rowDivision;
}

function canEditJobWithPermission(permissions, job, permissionKey) {
  if (!permissions?.[permissionKey] || !job) return false;
  if (['Developer', 'Director', 'Manager'].includes(permissions.role)) return true;
  return [job.division, ...(job.sub_divisions || []).map((item) => item.division)]
    .filter(Boolean)
    .includes(permissions.division);
}

function sanitizeDocumentFileName(fileName) {
  const cleaned = String(fileName || 'document')
    .normalize('NFKD')
    .replace(/[^\w.\-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  return cleaned || 'document';
}

function formatMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '-';
  return amount.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

function formatPercent(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '-';
  return amount.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 1 });
}

function formatLeadTime(value) {
  const days = Number(value);
  if (!Number.isFinite(days)) return '-';
  return `${days} day${days === 1 ? '' : 's'}`;
}

function formatQuantity(value, unit = '') {
  const quantity = Number(value);
  if (!Number.isFinite(quantity)) return '-';
  const formatted = quantity.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return unit ? `${formatted} ${unit}` : formatted;
}

function parseOptionalNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeImportHeader(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeCostCode(value) {
  const withoutCommas = String(value || '').trim().toUpperCase().replace(/,/g, '').replace(/\s+/g, '');
  const withoutDecimalZeros = withoutCommas.replace(/\.0+$/, '');
  return withoutDecimalZeros.replace(/[^A-Z0-9]/g, '');
}

function parseMoneyValue(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const isParenthesesNegative = /^\(.*\)$/.test(raw);
  const cleaned = raw.replace(/[,$%\s()]/g, '');
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return isParenthesesNegative ? -parsed : parsed;
}

function detectDelimiter(line) {
  const candidates = [',', '\t', ';', '|'];
  return candidates
    .map((delimiter) => ({
      delimiter,
      count: parseDelimitedLine(line, delimiter).length,
    }))
    .sort((a, b) => b.count - a.count)[0]?.delimiter || ',';
}

function parseDelimitedLine(line, delimiter) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const nextCharacter = line[index + 1];

    if (character === '"' && inQuotes && nextCharacter === '"') {
      current += '"';
      index += 1;
    } else if (character === '"') {
      inQuotes = !inQuotes;
    } else if (character === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += character;
    }
  }

  cells.push(current.trim());
  return cells;
}

function parseDelimitedText(text) {
  const lines = String(text || '').split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return [];

  const delimiter = detectDelimiter(lines[0]);
  const headers = parseDelimitedLine(lines[0], delimiter).map(normalizeImportHeader);

  return lines.slice(1).map((line) => {
    const cells = parseDelimitedLine(line, delimiter);
    return headers.reduce((row, header, index) => {
      row[header] = cells[index] ?? '';
      return row;
    }, {});
  });
}

function pdfTextItemsToLines(items) {
  const positioned = items
    .map((item) => ({
      text: String(item.str || '').trim(),
      x: Number(item.transform?.[4]) || 0,
      y: Number(item.transform?.[5]) || 0,
    }))
    .filter((item) => item.text);
  const rows = [];

  positioned
    .sort((a, b) => (Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x))
    .forEach((item) => {
      const row = rows.find((candidate) => Math.abs(candidate.y - item.y) <= 2);
      if (row) {
        row.items.push(item);
      } else {
        rows.push({ y: item.y, items: [item] });
      }
    });

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => row.items.sort((a, b) => a.x - b.x).map((item) => item.text).join(' '))
    .join('\n');
}

function isStaleDynamicImportError(error) {
  const message = String(error?.message || error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(message);
}

async function extractImportTextFromFile(file) {
  if (!file) return '';

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return file.text();

  let pdfjsLib;
  let pdfjsWorker;
  try {
    [pdfjsLib, pdfjsWorker] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.mjs?url'),
    ]);
  } catch (error) {
    if (isStaleDynamicImportError(error)) {
      throw new Error('The app was updated while this browser tab was open. Refresh the page, then import the cost report again.');
    }
    throw error;
  }

  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker.default;
  const document = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pageTexts = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const textContent = await page.getTextContent();
    pageTexts.push(pdfTextItemsToLines(textContent.items));
  }

  return pageTexts.join('\n');
}

function firstPresentValue(row, headerCandidates) {
  const key = headerCandidates.find((candidate) => row[candidate] !== undefined);
  return key ? row[key] : '';
}

function actualsByCostCodeFromDelimitedReport(text) {
  const rows = parseDelimitedText(text);
  if (!rows.length) return null;

  const costCodeHeaders = ['costcode', 'costcodes', 'code', 'costcodedescription', 'phasecode', 'phase', 'jobcostcode', 'costtypecode'];
  const actualHeaders = ['actual', 'actualcost', 'actualcosts', 'actualcostamount', 'actualamount', 'jobtodatecost', 'jtdcost', 'costtodate', 'cost', 'actcost'];
  const actualsByCode = new Map();
  let parsedRows = 0;

  rows.forEach((row) => {
    const costCode = normalizeCostCode(firstPresentValue(row, costCodeHeaders));
    const actual = parseMoneyValue(firstPresentValue(row, actualHeaders));
    if (!costCode || actual === null) return;
    parsedRows += 1;
    actualsByCode.set(costCode, (actualsByCode.get(costCode) || 0) + actual);
  });

  return parsedRows ? actualsByCode : null;
}

function actualsByCostCodeFromEstimateActualsText(text) {
  const actualsByCode = new Map();
  const rowPattern = /^(\d{1,3}(?:\.\d+)*)\s+.+?\s+(-?\(?\$?[\d,]+\.\d{2}\)?)\s+(-?\(?\$?[\d,]+\.\d{2}\)?)\s+(-?\(?\$?[\d,]+\.\d{2}\)?)\s+(-?\(?\$?[\d,]+\.\d{2}\)?)$/;

  String(text || '').split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || /^total\b/i.test(trimmed)) return;

    const match = trimmed.match(rowPattern);
    if (!match) return;

    const costCode = normalizeCostCode(match[1]);
    const actual = parseMoneyValue(match[3]);
    if (!costCode || actual === null) return;

    actualsByCode.set(costCode, (actualsByCode.get(costCode) || 0) + actual);
  });

  return actualsByCode.size ? actualsByCode : null;
}

function actualsByCostCodeFromReport(text) {
  const actualsByCode = actualsByCostCodeFromDelimitedReport(text)
    || actualsByCostCodeFromEstimateActualsText(text);

  if (actualsByCode) return actualsByCode;

  throw new Error('The cost report needs cost-code rows and actual-cost values.');
}

function estimatedCostsByCostCodeFromReport(text) {
  const values = new Map();
  const pattern = /^(\d{1,3}(?:\.\d+)*)\s+.+?\s+(-?\(?\$?[\d,]+\.\d{2}\)?)/;
  String(text || '').split(/\r?\n/).forEach((line) => { const match = line.trim().match(pattern); if (match && !/^total\b/i.test(line.trim())) values.set(normalizeCostCode(match[1]), parseMoneyValue(match[2])); });
  if (!values.size) throw new Error('The cost report needs cost-code rows with Est. Cost values.');
  return values;
}


function normalizeBudgetCategoryInput(value) {
  const normalized = String(value || '').toLowerCase().replace(/[^a-z]/g, '');
  const matches = {
    material: 'material',
    materials: 'material',
    labor: 'labor',
    labour: 'labor',
    subcontractor: 'subcontractor',
    subcontractors: 'subcontractor',
    sub: 'subcontractor',
    equipment: 'equipment',
    permit: 'permit',
    permits: 'permit',
    ohp: 'ohp_fee',
    ohpfee: 'ohp_fee',
    overheadprofit: 'ohp_fee',
    overheadandprofit: 'ohp_fee',
    fee: 'ohp_fee',
    other: 'other',
    misc: 'other',
    miscellaneous: 'other',
  };
  return matches[normalized] || 'other';
}

function parseBulkBudgetRows(text) {
  const rows = parseDelimitedText(text);
  if (!rows.length) {
    throw new Error('Paste budget rows with a header row before importing.');
  }

  const parsed = rows.map((row, index) => {
    const description = String(firstPresentValue(row, ['description', 'desc', 'item', 'name', 'scope']) || '').trim();
    const costCode = String(firstPresentValue(row, ['costcode', 'code', 'phase', 'phasecode', 'jobcostcode']) || '').trim();
    const category = normalizeBudgetCategoryInput(firstPresentValue(row, ['category', 'type', 'costtype']));
    const budgetAmount = parseMoneyValue(firstPresentValue(row, ['original', 'originalbudget', 'budget', 'budgetamount', 'initialbudget'])) || 0;
    const forecastFinal = parseMoneyValue(firstPresentValue(row, ['forecastfinal', 'finalforecast', 'forecastfinalamount', 'completionforecast', 'completionforecastamount']));
    const scheduleOfValues = parseMoneyValue(firstPresentValue(row, ['sov', 'scheduleofvalues', 'scheduleofvaluesamount', 'billingvalue', 'billingschedule']));

    return {
      rowNumber: index + 2,
      category,
      cost_code: costCode || null,
      description,
      budget_amount: budgetAmount,
      budget_change_amount: parseMoneyValue(firstPresentValue(row, ['changes', 'change', 'budgetchanges', 'changeorders', 'budgetchangeamount'])) || 0,
      actual_cost_amount: parseMoneyValue(firstPresentValue(row, ['actual', 'actualcost', 'actualcostamount'])) || 0,
      committed_cost_amount: parseMoneyValue(firstPresentValue(row, ['committed', 'committedcost', 'committedcostamount'])) || 0,
      forecast_to_complete_amount: parseMoneyValue(firstPresentValue(row, ['monthlyforecast', 'forecastthismonth', 'forecastmonth', 'forecasttocomplete', 'forecasttocompleteamount'])) || 0,
      forecast_final_amount: forecastFinal === null ? budgetAmount : forecastFinal,
      schedule_of_values_amount: scheduleOfValues === null ? 0 : scheduleOfValues,
      note: String(firstPresentValue(row, ['note', 'notes', 'comment', 'comments']) || '').trim() || null,
      reason: String(firstPresentValue(row, ['reason', 'auditreason', 'changereason']) || '').trim(),
    };
  }).filter((row) => row.description || row.cost_code);

  const missingDescription = parsed.find((row) => !row.description);
  if (missingDescription) {
    throw new Error(`Bulk budget row ${missingDescription.rowNumber} needs a description.`);
  }

  return parsed;
}

function sumField(rows, field) {
  return rows.reduce((total, row) => total + (Number(row[field]) || 0), 0);
}

function revisedBudget(row) {
  return (Number(row.budget_amount) || 0) + (Number(row.budget_change_amount) || 0);
}

function changeOrderBudgetImpact(row) {
  return row?.status === 'approved' ? Number(row.price_amount || 0) : 0;
}

function forecastFinal(row) {
  if (row?.forecast_final_amount === null || row?.forecast_final_amount === undefined || row?.forecast_final_amount === '') {
    return Number(row?.budget_amount) || 0;
  }
  return Number(row.forecast_final_amount) || 0;
}

function budgetRemaining(row) {
  return revisedBudget(row) - (Number(row.actual_cost_amount) || 0);
}

function forecastedBudgetRemaining(row) {
  return revisedBudget(row) - forecastFinal(row);
}

function projectDivisionLabel(row) {
  const projectDivision = row?.project_division;
  if (projectDivision?._financialName) return resolvedDivisionLabel(projectDivision);
  if (row?._financialName?.catalogue_division_name) return `Division ${row._financialName.catalogue_division_code} - ${row._financialName.effective_division_name || row._financialName.catalogue_division_name}`;
  if (projectDivision?.id) {
    return projectDivision.code
      ? financialDivisionLabel(projectDivision.code, projectDivision.name)
      : projectDivision.name || 'Unnamed project division';
  }
  const costCodeDivision = String(row?.cost_code || '').match(/^\d{2}/)?.[0];
  return costCodeDivision
    ? financialDivisionLabel(costCodeDivision, PROJECT_DIVISION_NAMES[costCodeDivision])
    : 'Unassigned project division';
}

function revenueDivisionLabel(row) {
  const division = row?.source_project_division;
  if (division?._financialName) return resolvedDivisionLabel(division);
  if (division?.id) return financialDivisionLabel(division.code, division.name);
  const code = String(row?.sov_line || '').match(/^\d{2}/)?.[0];
  return code ? financialDivisionLabel(code, PROJECT_DIVISION_NAMES[code]) : 'Unassigned project division';
}

function revenueDivisionSortOrder(row) {
  const code = String(row?.sov_line || '').match(/^\d{2}/)?.[0];
  return row?.source_project_division?.sort_order ?? Number(code || 999);
}

function budgetLineLabel(row) {
  if (!row?.id) return 'Unassigned budget line';
  return [row.cost_code, row.description || 'Untitled budget line'].filter(Boolean).join(' - ');
}

function revisedRevenue(row) {
  return (Number(row.scheduled_value_amount) || 0) + (Number(row.approved_change_amount) || 0);
}

function remainingToBill(row) {
  return revisedRevenue(row) - (Number(row.billed_to_date_amount) || 0);
}

function billedPercent(row) {
  const revised = revisedRevenue(row);
  if (!revised) return null;
  return (Number(row.billed_to_date_amount) || 0) / revised;
}

function daysUntil(value) {
  if (!value) return null;
  const target = new Date(`${value}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

function schedulePlannedStart(row) {
  return row.initial_start_date || row.target_date || row.initial_completion_date || '';
}

function schedulePlannedFinish(row) {
  if (row.initial_completion_date) return row.initial_completion_date;
  const start = parseDateOnly(schedulePlannedStart(row));
  const duration = Number(row.duration_days);
  if (start && Number.isFinite(duration) && duration > 0) {
    return toDateOnlyString(addDays(start, duration - 1));
  }
  return row.target_date || '';
}

function scheduleActualStart(row) {
  return row.actual_start_date || '';
}

function scheduleActualFinish(row) {
  if (row.actual_completion_date) return row.actual_completion_date;
  const start = parseDateOnly(scheduleActualStart(row));
  const duration = Number(row.duration_days);
  if (start && Number.isFinite(duration) && duration > 0) {
    return toDateOnlyString(addDays(start, duration - 1));
  }
  return '';
}

const JOB_COLUMNS = [
  { key: 'name', header: 'Job', render: (row) => <strong>{jobLabel(row)}</strong> },
  { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status}>{formatStatus(row.status)}</StatusBadge> },
  { key: 'job_type', header: 'Type', render: (row) => formatJobType(row.job_type) },
  { key: 'division', header: 'Department', fallback: 'Unassigned' },
  { key: 'updated_at', header: 'Updated', render: (row) => formatDateTime(row.updated_at) },
];

const JOB_DOCUMENT_COLUMNS = [
  { key: 'file_name', header: 'Document', render: (row) => <strong>{row.file_name || 'Untitled document'}</strong> },
  { key: 'document_type', header: 'Category', render: (row) => documentCategoryLabel(row.document_type) },
  { key: 'description', header: 'Description', fallback: 'No description' },
  { key: 'created_by', header: 'Uploaded by', fallback: 'Not recorded' },
  { key: 'created_at', header: 'Uploaded', render: (row) => formatDateTime(row.created_at) },
];

const JOB_BUYOUT_COLUMNS = [
  { key: 'item_description', header: 'Item', render: (row) => <strong>{row.item_description || 'Untitled buyout item'}</strong> },
  { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status}>{formatBuyoutStatus(row.status)}</StatusBadge> },
  { key: 'quantity_needed', header: 'Qty', render: (row) => row.quantity_needed ?? 1, align: 'right' },
  { key: 'vendor_note', header: 'Vendor / source', fallback: '-' },
  { key: 'budget_amount', header: 'Budget', render: (row) => formatMoney(row.budget_amount), align: 'right' },
  { key: 'initial_value', header: 'Initial value', render: (row) => formatMoney(row.initial_value), align: 'right' },
  { key: 'actual_value', header: 'Actual value', render: (row) => formatMoney(row.actual_value), align: 'right' },
  { key: 'initial_lead_time_days', header: 'Initial lead', render: (row) => formatLeadTime(row.initial_lead_time_days), align: 'right' },
  { key: 'actual_lead_time_days', header: 'Actual lead', render: (row) => formatLeadTime(row.actual_lead_time_days), align: 'right' },
];

const JOB_SCHEDULE_COLUMNS = [
  { key: 'display_order', header: '#', render: (row) => Number(row.display_order) || 0, align: 'right' },
  { key: 'title', header: 'Milestone / task', render: (row) => <strong>{row.title || 'Untitled schedule item'}</strong> },
  { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status}>{formatScheduleStatus(row.status)}</StatusBadge> },
  { key: 'initial_start_date', header: 'Initial start', render: (row) => formatDate(row.initial_start_date) },
  { key: 'actual_start_date', header: 'Actual start', render: (row) => formatDate(row.actual_start_date) },
  { key: 'initial_completion_date', header: 'Initial finish', render: (row) => formatDate(row.initial_completion_date || row.target_date) },
  { key: 'actual_completion_date', header: 'Actual finish', render: (row) => formatDate(row.actual_completion_date) },
  { key: 'duration_days', header: 'Duration', render: (row) => row.duration_days ?? '-', align: 'right' },
  {
    key: 'timing',
    header: 'Timing',
    render: (row) => {
      const remaining = daysUntil(row.actual_completion_date || row.initial_completion_date || row.target_date);
      if (remaining === null) return 'No date';
      if (remaining < 0) return `${Math.abs(remaining)} day${Math.abs(remaining) === 1 ? '' : 's'} late`;
      if (remaining === 0) return 'Due today';
      return `${remaining} day${remaining === 1 ? '' : 's'} out`;
    },
  },
  { key: 'dependencies', header: 'Dependencies', fallback: '-' },
  { key: 'description', header: 'Description', fallback: '-' },
  { key: 'note', header: 'Notes', fallback: '-' },
];

const JOB_TRANSACTION_COLUMNS = [
  { key: 'occurred_at', header: 'Date', render: (row) => formatDateTime(row.occurred_at || row.transaction_created_at) },
  { key: 'item_name', header: 'Item', render: (row) => <strong>{row.item_name || 'Unknown item'}</strong> },
  { key: 'material_code', header: 'Code', fallback: '-' },
  { key: 'quantity', header: 'Quantity', render: (row) => formatQuantity(row.quantity, row.unit_of_measure), align: 'right' },
  { key: 'source_location_label', header: 'Source location', render: (row) => row.source_location_label || row.source_bin_label || row.source_bin_code || '-' },
  { key: 'transaction_type', header: 'Type', render: (row) => <StatusBadge status={row.transaction_type}>{formatTransactionType(row.transaction_type)}</StatusBadge> },
  { key: 'performed_by', header: 'Performed by', fallback: '-' },
  { key: 'note', header: 'Notes', fallback: '-' },
];

function useJobsDirectory({ enabled }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    jobs: EMPTY_JOBS,
  });

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!enabled) {
        setState((current) => ({ ...current, isLoading: false }));
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));

      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client
          .from('jobs')
          .select(JOB_SELECT_FIELDS)
          .order('updated_at', { ascending: false })
          .order('created_at', { ascending: false });

        if (error) throw error;

        if (isMounted) {
          setState({
            isLoading: false,
            error: null,
            jobs: data ?? EMPTY_JOBS,
          });
        }
      } catch (error) {
        console.error('Jobs failed to load', error);
        if (isMounted) {
          setState({
            isLoading: false,
            error,
            jobs: EMPTY_JOBS,
          });
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [enabled, getToken, refreshKey]);

  return {
    ...state,
    reload: () => setRefreshKey((current) => current + 1),
  };
}

function useJobDocuments({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    documents: [],
  });

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, documents: [] });
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));

      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data: jobDocumentsData, error: jobDocumentsError } = await client
          .from('documents')
          .select(JOB_DOCUMENT_SELECT_FIELDS)
          .eq('owner_type', 'job')
          .eq('owner_id', jobId)
          .is('archived_at', null)
          .order('created_at', { ascending: false });

        if (jobDocumentsError) throw jobDocumentsError;

        const { data: changeOrderRows, error: changeOrderError } = await client
          .from('change_orders')
          .select('id')
          .eq('job_id', jobId)
          .is('archived_at', null);

        if (changeOrderError) throw changeOrderError;

        const changeOrderIds = (changeOrderRows ?? []).map((row) => row.id).filter(Boolean);
        let changeOrderDocumentsData = [];

        if (changeOrderIds.length) {
          const { data, error } = await client
            .from('documents')
            .select(JOB_DOCUMENT_SELECT_FIELDS)
            .eq('owner_type', 'change_order')
            .in('owner_id', changeOrderIds)
            .is('archived_at', null)
            .order('created_at', { ascending: false });

          if (error) throw error;
          changeOrderDocumentsData = data ?? [];
        }

        const documents = [...(jobDocumentsData ?? []), ...changeOrderDocumentsData]
          .sort((left, right) => new Date(right.created_at || 0) - new Date(left.created_at || 0));

        if (isMounted) {
          setState({
            isLoading: false,
            error: null,
            documents,
          });
        }
      } catch (error) {
        console.error('Job documents failed to load', error);
        if (isMounted) {
          setState({
            isLoading: false,
            error,
            documents: [],
          });
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [enabled, getToken, jobId, refreshKey]);

  return {
    ...state,
    reload: () => setRefreshKey((current) => current + 1),
  };
}

function useJobAssignmentDirectory({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({ isLoading: false, error: null, rows: [] });
  useEffect(() => {
    let isMounted = true;
    async function load() {
      if (!enabled || !jobId) { setState({ isLoading: false, error: null, rows: [] }); return; }
      setState((current) => ({ ...current, isLoading: true, error: null }));
      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client.rpc('read_job_assignment_directory_v5', { p_job_id: jobId });
        if (error) throw error;
        if (isMounted) setState({ isLoading: false, error: null, rows: data ?? [] });
      } catch (error) {
        if (isMounted) setState({ isLoading: false, error, rows: [] });
      }
    }
    load();
    return () => { isMounted = false; };
  }, [enabled, getToken, jobId, refreshKey]);
  return { ...state, reload: () => setRefreshKey((current) => current + 1) };
}

function useJobBuyoutLines({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    lines: EMPTY_BUYOUT_LINES,
  });

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, lines: EMPTY_BUYOUT_LINES });
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));

      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client
          .from('job_buyout_lines')
          .select(JOB_BUYOUT_SELECT_FIELDS)
          .eq('job_id', jobId)
          .is('archived_at', null)
          .order('created_at', { ascending: false });

        if (error) throw error;

        if (isMounted) {
          setState({
            isLoading: false,
            error: null,
            lines: data ?? EMPTY_BUYOUT_LINES,
          });
        }
      } catch (error) {
        console.error('Job buyout failed to load', error);
        if (isMounted) {
          setState({
            isLoading: false,
            error,
            lines: EMPTY_BUYOUT_LINES,
          });
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [enabled, getToken, jobId, refreshKey]);

  return {
    ...state,
    reload: () => setRefreshKey((current) => current + 1),
  };
}

function useJobBuyoutVendorQuotes({ enabled, buyoutLineIds }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    rows: EMPTY_BUYOUT_VENDOR_QUOTES,
  });
  const buyoutLineKey = useMemo(() => (buyoutLineIds || []).filter(Boolean).sort().join(','), [buyoutLineIds]);

  useEffect(() => {
    let isMounted = true;

    async function load() {
      const ids = buyoutLineKey ? buyoutLineKey.split(',') : [];
      if (!enabled || ids.length === 0) {
        setState({ isLoading: false, error: null, rows: EMPTY_BUYOUT_VENDOR_QUOTES });
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));
      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client
          .from('job_buyout_vendor_quotes')
          .select('*')
          .in('buyout_line_id', ids)
          .order('created_at', { ascending: true });
        if (error) throw error;
        if (isMounted) setState({ isLoading: false, error: null, rows: data ?? EMPTY_BUYOUT_VENDOR_QUOTES });
      } catch (error) {
        console.error('Buyout vendor quotes failed to load', error);
        if (isMounted) setState({ isLoading: false, error, rows: EMPTY_BUYOUT_VENDOR_QUOTES });
      }
    }

    load();
    return () => { isMounted = false; };
  }, [buyoutLineKey, enabled, getToken, refreshKey]);

  return { ...state, reload: () => setRefreshKey((current) => current + 1) };
}

function useJobBudgetLines({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(()=>{const refresh=()=>setRefreshKey(value=>value+1);window.addEventListener('northgate:financial-catalogue-updated',refresh);return()=>window.removeEventListener('northgate:financial-catalogue-updated',refresh);},[]);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    lines: EMPTY_BUDGET_LINES,
    divisions: [],
  });

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, lines: EMPTY_BUDGET_LINES, divisions: [] });
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));

      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client
          .from('job_budget_lines')
          .select(JOB_BUDGET_SELECT_FIELDS)
          .eq('job_id', jobId)
          .is('archived_at', null)
          .order('cost_code', { ascending: true, nullsFirst: false })
          .order('created_at', { ascending: false });

        if (error) throw error;
        const names=await client.rpc('read_job_financial_names',{p_job_id:jobId});
        if(names.error)throw names.error;

        if (isMounted) {
          setState({
            isLoading: false,
            loadedJobId: jobId,
            loadedRefreshKey: refreshKey,
            error: null,
            lines: mergeFinancialNames(data ?? EMPTY_BUDGET_LINES, names.data || {}),
            divisions: names.data?.divisions || [],
          });
        }
      } catch (error) {
        console.error('Job financials failed to load', error);
        if (isMounted) {
          setState({
            isLoading: false,
            loadedJobId: jobId,
            loadedRefreshKey: refreshKey,
            error,
            lines: EMPTY_BUDGET_LINES,
            divisions: [],
          });
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [enabled, getToken, jobId, refreshKey]);

  return {
    ...state, matchesJob: enabled && state.loadedJobId === jobId && state.loadedRefreshKey === refreshKey,
    reload: () => setRefreshKey((current) => current + 1),
  };
}

function useJobRevenueLines({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(()=>{const refresh=()=>setRefreshKey(value=>value+1);window.addEventListener('northgate:financial-catalogue-updated',refresh);return()=>window.removeEventListener('northgate:financial-catalogue-updated',refresh);},[]);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    lines: EMPTY_REVENUE_LINES,
  });

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, lines: EMPTY_REVENUE_LINES });
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));

      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client
          .from('job_revenue_lines')
          .select(JOB_REVENUE_SELECT_FIELDS)
          .eq('job_id', jobId)
          .is('archived_at', null)
          .order('sov_line', { ascending: true, nullsFirst: false })
          .order('created_at', { ascending: false });

        if (error) throw error;
        const names=await client.rpc('read_job_financial_names',{p_job_id:jobId});
        if(names.error)throw names.error;

        if (isMounted) {
          setState({
            isLoading: false,
            loadedJobId: jobId,
            loadedRefreshKey: refreshKey,
            error: null,
            lines: mergeFinancialNames(data ?? EMPTY_REVENUE_LINES,names.data || {}),
          });
        }
      } catch (error) {
        console.error('Job revenue lines failed to load', error);
        if (isMounted) {
          setState({
            isLoading: false,
            loadedJobId: jobId,
            loadedRefreshKey: refreshKey,
            error,
            lines: EMPTY_REVENUE_LINES,
          });
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [enabled, getToken, jobId, refreshKey]);

  return {
    ...state, matchesJob: enabled && state.loadedJobId === jobId && state.loadedRefreshKey === refreshKey,
    reload: () => setRefreshKey((current) => current + 1),
  };
}

function useJobChangeOrders({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({ isLoading: false, error: null, rows: EMPTY_CHANGE_ORDERS });

  useEffect(() => {
    let isMounted = true;
    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, rows: EMPTY_CHANGE_ORDERS });
        return;
      }
      setState((current) => ({ ...current, isLoading: true, error: null }));
      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client
          .from('change_orders')
          .select(JOB_CHANGE_ORDER_SELECT_FIELDS)
          .eq('job_id', jobId)
          .order('created_at', { ascending: false });
        if (error) throw error;
        if (isMounted) setState({ isLoading: false, loadedJobId: jobId, loadedRefreshKey: refreshKey, error: null, rows: data ?? EMPTY_CHANGE_ORDERS });
      } catch (error) {
        console.error('Job change orders failed to load', error);
        if (isMounted) setState({ isLoading: false, loadedJobId: jobId, loadedRefreshKey: refreshKey, error, rows: EMPTY_CHANGE_ORDERS });
      }
    }
    load();
    return () => { isMounted = false; };
  }, [enabled, getToken, jobId, refreshKey]);

  return { ...state, matchesJob: enabled && state.loadedJobId === jobId && state.loadedRefreshKey === refreshKey, reload: () => setRefreshKey((current) => current + 1) };
}

function useJobChangeOrderPostings({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({ isLoading: false, error: null, rows: [] });

  useEffect(() => {
    let isMounted = true;
    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, rows: [] });
        return;
      }
      setState((current) => ({ ...current, isLoading: true, error: null }));
      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client.from('change_order_financial_postings').select('*').eq('job_id', jobId);
        if (error) throw error;
        if (isMounted) setState({ isLoading: false, loadedJobId: jobId, loadedRefreshKey: refreshKey, error: null, rows: data || [] });
      } catch (error) {
        if (isMounted) setState({ isLoading: false, loadedJobId: jobId, loadedRefreshKey: refreshKey, error, rows: [] });
      }
    }
    load();
    return () => { isMounted = false; };
  }, [enabled, getToken, jobId, refreshKey]);

  return { ...state, matchesJob: enabled && state.loadedJobId === jobId && state.loadedRefreshKey === refreshKey, reload: () => setRefreshKey((current) => current + 1) };
}

function useJobScheduleItems({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    items: EMPTY_SCHEDULE_ITEMS,
  });

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, items: EMPTY_SCHEDULE_ITEMS });
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));

      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client
          .from('job_schedule_items')
          .select(JOB_SCHEDULE_SELECT_FIELDS)
          .eq('job_id', jobId)
          .is('archived_at', null)
          .order('sort_order', { ascending: true })
          .order('target_date', { ascending: true, nullsFirst: false })
          .order('created_at', { ascending: true });

        if (error) throw error;

        if (isMounted) {
          setState({
            isLoading: false,
            error: null,
            items: data ?? EMPTY_SCHEDULE_ITEMS,
          });
        }
      } catch (error) {
        console.error('Job schedule failed to load', error);
        if (isMounted) {
          setState({
            isLoading: false,
            error,
            items: EMPTY_SCHEDULE_ITEMS,
          });
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [enabled, getToken, jobId, refreshKey]);

  return {
    ...state,
    reload: () => setRefreshKey((current) => current + 1),
  };
}

function useJobTransactions({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    rows: EMPTY_JOB_TRANSACTIONS,
  });

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, rows: EMPTY_JOB_TRANSACTIONS });
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));

      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client
          .from('job_transaction_log')
          .select(JOB_TRANSACTION_SELECT_FIELDS)
          .eq('job_id', jobId)
          .order('occurred_at', { ascending: false })
          .order('ledger_sequence', { ascending: false });

        if (error) throw error;

        if (isMounted) {
          setState({
            isLoading: false,
            error: null,
            rows: data ?? EMPTY_JOB_TRANSACTIONS,
          });
        }
      } catch (error) {
        console.error('Job transactions failed to load', error);
        if (isMounted) {
          setState({
            isLoading: false,
            error,
            rows: EMPTY_JOB_TRANSACTIONS,
          });
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [enabled, getToken, jobId, refreshKey]);

  return {
    ...state,
    reload: () => setRefreshKey((current) => current + 1),
  };
}

function useJobChangeHistory({ enabled, jobId }) {
  const { getToken } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({
    isLoading: false,
    error: null,
    rows: EMPTY_JOB_HISTORY,
  });

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!enabled || !jobId) {
        setState({ isLoading: false, error: null, rows: EMPTY_JOB_HISTORY });
        return;
      }

      setState((current) => ({ ...current, isLoading: true, error: null }));

      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client.rpc('read_job_change_history', {
          p_job_id: jobId,
          p_limit: 100,
        });

        if (error) throw error;

        if (isMounted) {
          setState({
            isLoading: false,
            error: null,
            rows: data ?? EMPTY_JOB_HISTORY,
          });
        }
      } catch (error) {
        console.error('Job history failed to load', error);
        if (isMounted) {
          setState({
            isLoading: false,
            error,
            rows: EMPTY_JOB_HISTORY,
          });
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [enabled, getToken, jobId, refreshKey]);

  return {
    ...state,
    reload: () => setRefreshKey((current) => current + 1),
  };
}

function renderFact(label, value, className = '') {
  return (
    <div className={`profile-field${className ? ` ${className}` : ''}`}>
      <span>{label}</span>
      <strong>{value || '-'}</strong>
    </div>
  );
}

function jobToForm(job) {
  if (!job) return DEFAULT_JOB_FORM;

  return {
    ...DEFAULT_JOB_FORM,
    division: job.division || '',
    sub_divisions: (job.sub_divisions || []).map((item) => item.division).filter(Boolean),
    job_number: job.job_number || (job.job_type === 'service_call' ? '' : job.address_line1 || ''),
    jobNumberAutofilled: !job.job_number && job.job_type !== 'service_call' && Boolean(job.address_line1),
    name: job.name || '',
    status: JOB_STATUS_OPTIONS.includes(job.status) ? job.status : 'active',
    job_type: job.job_type === 'service_call' ? 'service_call' : 'job',
    service_call_number: job.service_call_number || '',
    address_line1: job.address_line1 || '',
    address_line2: job.address_line2 || '',
    city: job.city || '',
    state: job.state || '',
    postal_code: job.postal_code || '',
    description: job.description || '',
    notes: job.notes || '',
  };
}

function jobAuditSnapshot(job) {
  if (!job) return null;

  return {
    id: job.id,
    division: job.division,
    sub_divisions: (job.sub_divisions || []).map((item) => item.division),
    job_number: job.job_number,
    name: job.name,
    status: job.status,
    description: job.description,
    notes: job.notes,
    address_line1: job.address_line1,
    address_line2: job.address_line2,
    city: job.city,
    state: job.state,
    postal_code: job.postal_code,
    job_type: job.job_type,
    service_call_number: job.service_call_number,
    archived_at: job.archived_at,
    archived_by: job.archived_by,
    archive_reason: job.archive_reason,
  };
}

function buyoutToForm(row) {
  if (!row) return DEFAULT_BUYOUT_FORM;

  return {
    ...DEFAULT_BUYOUT_FORM,
    id: row.id || '',
    is_protected_financial: row.is_protected_financial === true,
    item_description: row.item_description || '',
    quantity_needed: String(row.quantity_needed ?? '1'),
    status: BUYOUT_STATUS_OPTIONS.includes(row.status) ? row.status : 'pending',
    vendor_note: row.vendor_note || '',
    budget_amount: row.budget_amount == null ? '' : String(row.budget_amount),
    initial_value: row.initial_value == null ? '' : String(row.initial_value),
    actual_value: row.actual_value == null ? '' : String(row.actual_value),
    initial_lead_time_days: row.initial_lead_time_days == null ? '' : String(row.initial_lead_time_days),
    actual_lead_time_days: row.actual_lead_time_days == null ? '' : String(row.actual_lead_time_days),
    note: row.note || '',
  };
}

function buyoutAuditSnapshot(row) {
  if (!row) return null;

  return {
    id: row.id,
    job_id: row.job_id,
    division: row.division,
    is_protected_financial: row.is_protected_financial === true,
    item_description: row.item_description,
    quantity_needed: row.quantity_needed,
    quantity_ordered: row.quantity_ordered,
    status: row.status,
    vendor_note: row.vendor_note,
    lead_time_note: row.lead_time_note,
    budget_amount: row.budget_amount,
    initial_value: row.initial_value,
    actual_value: row.actual_value,
    initial_lead_time_days: row.initial_lead_time_days,
    actual_lead_time_days: row.actual_lead_time_days,
    note: row.note,
    archived_at: row.archived_at,
    archived_by: row.archived_by,
    archive_reason: row.archive_reason,
  };
}

function vendorQuoteToForm(row) {
  if (!row) return DEFAULT_VENDOR_QUOTE_FORM;
  return {
    ...DEFAULT_VENDOR_QUOTE_FORM,
    id: row.id || '',
    buyout_line_id: row.buyout_line_id || '',
    vendor_name: row.vendor_name || '',
    contact_name: row.contact_name || '',
    contact_email: row.contact_email || '',
    request_status: VENDOR_QUOTE_STATUS_OPTIONS.includes(row.request_status) ? row.request_status : 'draft',
    quote_number: row.quote_number || '',
    quoted_amount: row.quoted_amount == null ? '' : String(row.quoted_amount),
    original_lead_time_days: row.original_lead_time_days == null ? '' : String(row.original_lead_time_days),
    current_lead_time_days: row.current_lead_time_days == null ? '' : String(row.current_lead_time_days),
    valid_until: row.valid_until || '',
    document_id: row.document_id || '',
    note: row.note || '',
  };
}

function vendorQuoteAuditSnapshot(row) {
  if (!row) return null;
  return {
    id: row.id,
    buyout_line_id: row.buyout_line_id,
    vendor_name: row.vendor_name,
    contact_name: row.contact_name,
    contact_email: row.contact_email,
    request_status: row.request_status,
    requested_at: row.requested_at,
    quote_number: row.quote_number,
    quoted_amount: row.quoted_amount,
    original_lead_time_days: row.original_lead_time_days,
    current_lead_time_days: row.current_lead_time_days,
    valid_until: row.valid_until,
    document_id: row.document_id,
    note: row.note,
    awarded_at: row.awarded_at,
    awarded_by: row.awarded_by,
  };
}

function budgetToForm(row) {
  if (!row) return DEFAULT_BUDGET_FORM;

  return {
    ...DEFAULT_BUDGET_FORM,
    expected_updated_at: row.updated_at,
    id: row.id || '',
    project_division_id: row.project_division_id || row.project_division?.id || '',
    project_division: row.project_division || null,
    category: BUDGET_CATEGORY_OPTIONS.includes(row.category) ? row.category : 'other',
    is_protected_financial: row.is_protected_financial === true,
    cost_code: row.cost_code || '',
    description: row.description || '',
    budget_amount: row.budget_amount == null ? '' : String(row.budget_amount),
    current_budget_override_amount: row.current_budget_override_amount == null ? '' : String(row.current_budget_override_amount),
    budget_change_amount: row.budget_change_amount == null ? '' : String(row.budget_change_amount),
    actual_cost_amount: row.actual_cost_amount == null ? '' : String(row.actual_cost_amount),
    committed_cost_amount: row.committed_cost_amount == null ? '' : String(row.committed_cost_amount),
    forecast_to_complete_amount: row.forecast_to_complete_amount == null ? '' : String(row.forecast_to_complete_amount),
    forecast_final_amount: row.forecast_final_amount == null ? String(row.budget_amount || 0) : String(row.forecast_final_amount),
    forecast_final_overridden: Number(row.forecast_final_amount || 0) !== Number(row.budget_amount || 0),
    schedule_of_values_amount: row.schedule_of_values_amount == null ? '' : String(row.schedule_of_values_amount),
    note: row.note || '',
  };
}

function budgetAuditSnapshot(row) {
  if (!row) return null;

  return {
    id: row.id,
    job_id: row.job_id,
    division: row.division,
    category: row.category,
    is_protected_financial: row.is_protected_financial === true,
    cost_code: row.cost_code,
    description: row.description,
    budget_amount: row.budget_amount,
    current_budget_override_amount: row.current_budget_override_amount,
    budget_change_amount: row.budget_change_amount,
    actual_cost_amount: row.actual_cost_amount,
    committed_cost_amount: row.committed_cost_amount,
    forecast_to_complete_amount: row.forecast_to_complete_amount,
    forecast_final_amount: row.forecast_final_amount,
    schedule_of_values_amount: row.schedule_of_values_amount,
    note: row.note,
    archived_at: row.archived_at,
    archived_by: row.archived_by,
    archive_reason: row.archive_reason,
  };
}

function revenueToForm(row) {
  if (!row) return DEFAULT_REVENUE_FORM;

  return {
    ...DEFAULT_REVENUE_FORM,
    id: row.id || '',
    expected_updated_at: row.updated_at || '',
    sov_line: row.sov_line || '',
    is_protected_financial: row.is_protected_financial === true,
    description: row.description || '',
    scheduled_value_amount: row.scheduled_value_amount == null ? '' : String(row.scheduled_value_amount),
    approved_change_amount: row.approved_change_amount == null ? '' : String(row.approved_change_amount),
    billed_to_date_amount: row.billed_to_date_amount == null ? '' : String(row.billed_to_date_amount),
    note: row.note || '',
  };
}

function scheduleAuditSnapshot(row) {
  if (!row) return null;

  return {
    id: row.id,
    job_id: row.job_id,
    division: row.division,
    title: row.title,
    description: row.description,
    target_date: row.target_date,
    initial_start_date: row.initial_start_date,
    actual_start_date: row.actual_start_date,
    initial_completion_date: row.initial_completion_date,
    actual_completion_date: row.actual_completion_date,
    duration_days: row.duration_days,
    dependencies: row.dependencies,
    status: row.status,
    sort_order: row.sort_order,
    note: row.note,
    archived_at: row.archived_at,
    archived_by: row.archived_by,
    archive_reason: row.archive_reason,
  };
}

function normalizeBudgetProtectedValue(value) {
  return value === null || value === undefined ? '' : String(value);
}

function budgetProtectedFieldsChanged(beforeRow, payload) {
  if (!beforeRow) return false;
  payload = { ...beforeRow, ...payload };

  return normalizeBudgetProtectedValue(beforeRow.category) !== normalizeBudgetProtectedValue(payload.category)
    || Boolean(beforeRow.is_protected_financial) !== Boolean(payload.is_protected_financial)
    || normalizeBudgetProtectedValue(beforeRow.cost_code) !== normalizeBudgetProtectedValue(payload.cost_code)
    || normalizeBudgetProtectedValue(beforeRow.description) !== normalizeBudgetProtectedValue(payload.description)
    || Number(beforeRow.budget_amount || 0) !== Number(payload.budget_amount || 0);
}

function budgetLineMatchKey(line) {
  return `${normalizeCostCode(line?.cost_code)}|${String(line?.description || '').trim().toLowerCase()}`;
}

export function JobsWorkspace({ permissions }) {
  const { getToken } = useAuth();
  const { setJobsNavState } = useOutletContext();
  const { user } = useUser();
  const location = useLocation();
  const navigate=useNavigate();
  const directory = useJobsDirectory({ enabled: permissions.permissionSource === 'server' });
  const [activeView, setActiveView] = useState(() => jobDirectorySectionFromSearch(location.search));
  const [directoryType, setDirectoryType] = useState('jobs');
  const recordRoute = jobRecordFromPath(location.pathname);
  const [localTab, setLocalTab] = useState('overview');
  const activeTab = recordRoute?.tab ?? localTab;
  const [divisionNameEditJobId,setDivisionNameEditJobId]=useState('');
  const [divisionNameEditor,setDivisionNameEditor]=useState({open:false,busy:false});
  const jobEditTriggerRef=useRef(null),divisionNameModeRef=useRef(null);
  const [permitPanelState,setPermitPanelState]=useState({dirty:false,busy:false});
  const [leavePermit,setLeavePermit]=useState(null);
  const permitNavigationApproved=useRef(false);
  const financialSectionNavigationApproved=useRef(null);
  const guardPermit=action=>{if(permitPanelState.busy)return;if(activeTab==='permits'&&permitPanelState.dirty)setLeavePermit(()=>action);else action();};
  const [localJobId, setLocalJobId] = useState('');
  const selectedJobId = recordRoute ? resolveJobRecordId(recordRoute, directory.jobs) : localJobId;
  function setActiveTab(next) {
    const url = recordRoute && selectedJobId && jobRecordUrl(jobRouteKey(selectedJob, directory.jobs), next);
    if (url) {
      if (url !== location.pathname) navigate(url, { state: { jobsDirectory: location.state?.jobsDirectory } });
    } else setLocalTab(next);
  }
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('browse');
  const [jobForm, setJobForm] = useState(DEFAULT_JOB_FORM);
  const [createdJobNavigation,setCreatedJobNavigation]=useState(null);
  useEffect(()=>{
    if(!createdJobNavigation||jobForm.isSaving)return;
    const {url,priorDirectory,replace=false}=createdJobNavigation;
    setCreatedJobNavigation(null);
    navigate(url,{replace,state:{jobsDirectory:priorDirectory}});
  },[createdJobNavigation,jobForm.isSaving,navigate]);
  const [jobAction, setJobAction] = useState({ action: '', error: null, success: '' });
  const [uploadState, setUploadState] = useState(DEFAULT_UPLOAD_STATE);
  const [documentCategoryFilter, setDocumentCategoryFilter] = useState('');
  const [documentSectionFilter,setDocumentSectionFilter]=useState('');
  const [documentTagFilter,setDocumentTagFilter]=useState('');
  const [documentAction, setDocumentAction] = useState({ id: '', action: '', error: null });
  const [buyoutForm, setBuyoutForm] = useState(DEFAULT_BUYOUT_FORM);
  const [buyoutWorkspaceMode, setBuyoutWorkspaceMode] = useState('');
  const [buyoutAction, setBuyoutAction] = useState({ id: '', action: '', error: null });
  const [buyoutQuoteUpload, setBuyoutQuoteUpload] = useState(DEFAULT_BUYOUT_QUOTE_UPLOAD);
  const [vendorQuoteForm, setVendorQuoteForm] = useState(DEFAULT_VENDOR_QUOTE_FORM);
  const [budgetForm, setBudgetForm] = useState(DEFAULT_BUDGET_FORM);
  const [budgetReasonOpen, setBudgetReasonOpen] = useState(false);
  const [isAddingBudgetLine, setIsAddingBudgetLine] = useState(false);
  const [isBudgetDivisionPickerOpen, setIsBudgetDivisionPickerOpen] = useState(false);
  const [budgetEditFocusField, setBudgetEditFocusField] = useState('');
  const [revenueForm, setRevenueForm] = useState(DEFAULT_REVENUE_FORM);
  const [isAddingRevenueLine, setIsAddingRevenueLine] = useState(false);
  const [revenueEditFocusField, setRevenueEditFocusField] = useState('');
  const [isBudgetImportOpen, setIsBudgetImportOpen] = useState(false);
  const [isBudgetTemplateOpen, setIsBudgetTemplateOpen] = useState(false);
  const [isBudgetBulkInputOpen, setIsBudgetBulkInputOpen] = useState(false);
  const [forecastJobId, setForecastJobId] = useState(null);
  const [legacyFinancialsLocation, setLegacyFinancialsLocation] = useState(null);
  const [v2BillingContext, setV2BillingContext] = useState(null);
  const [v2FinancialsDirty,setV2FinancialsDirty] = useState(false);
  const [financialsWorkspaceJobId, setFinancialsWorkspaceJobId] = useState(null);
  const [collapsedBudgetDivisions, setCollapsedBudgetDivisions] = useState({});
  const [collapsedRevenueDivisions, setCollapsedRevenueDivisions] = useState({});
  const [changeOrderWorkspaceOrder, setChangeOrderWorkspaceOrder] = useState(undefined);
  const [guidedChangeOrder, setGuidedChangeOrder] = useState(undefined);
  const [changeOrderSort, setChangeOrderSort] = useState({ key: '', direction: 'asc' });
  const [adjustmentView, setAdjustmentView] = useState('all');
  const [approvedAdjustmentJob, setApprovedAdjustmentJob] = useState(null);
  const [budgetImport, setBudgetImport] = useState(DEFAULT_BUDGET_IMPORT);
  const [budgetBulkInput, setBudgetBulkInput] = useState(DEFAULT_BUDGET_BULK_INPUT);
  const [budgetTemplateAction, setBudgetTemplateAction] = useState({ key: '', error: null, success: '' });
  const [financialCatalogue, setFinancialCatalogue] = useState([]);
  const [financialMasterDivisions,setFinancialMasterDivisions] = useState([]);
  const [catalogueSearch, setCatalogueSearch] = useState('');
  const [catalogueSelectedIds, setCatalogueSelectedIds] = useState([]);
  const [scheduleForm, setScheduleForm] = useState(DEFAULT_SCHEDULE_FORM);
  const [isAddingScheduleItem, setIsAddingScheduleItem] = useState(false);
  const [jobAssignmentAction, setJobAssignmentAction] = useState({ userId: '', error: null });
  const [scheduleAction, setScheduleAction] = useState({ id: '', action: '', error: null });
  const [schedulePrintMode, setSchedulePrintMode] = useState('');
  const [jobConfirmation, setJobConfirmation] = useState(null);
  const [financialExportOpen, setFinancialExportOpen] = useState(false);
  const [isPrimaryOpen, setIsPrimaryOpen] = useState(false);
  const [isPrimaryCollapsed, setIsPrimaryCollapsed] = useState(false);
  const previousSelectedJobIdRef = useRef('');
  const budgetFeedbackRef = useRef(null);

  useEffect(() => {
    if (activeTab === 'financials' && (budgetForm.error || budgetForm.success)) {
      const chrome=[...document.querySelectorAll('.ng-shell__header,.ng-environment-banner')];
      if(budgetFeedbackRef.current){
        budgetFeedbackRef.current.style.scrollMarginBlockStart=`${8+chrome.reduce((height,node)=>height+node.getBoundingClientRect().height,0)}px`;
        budgetFeedbackRef.current.style.scrollMarginBlockEnd='8px';
      }
      budgetFeedbackRef.current?.focus({ preventScroll: true });
      budgetFeedbackRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeTab, budgetForm.error, budgetForm.success]);

  const jobs = directory.jobs;
  const canCreateJobs = permissions?.canCreateJobs === true;
  const canManageJobs = permissions?.canManageJobs === true;
  const canViewFinancials = permissions?.canViewProjectFinancials === true;
  const canViewProtectedProjectFinancials = permissions?.canViewProtectedProjectFinancials === true;

  const directoryJobs = useMemo(
    () => jobs.filter((job) => directoryType === 'service_calls'
      ? job.job_type === 'service_call'
      : job.job_type !== 'service_call'),
    [directoryType, jobs],
  );

  const countsByStatus = useMemo(() => JOB_STATUS_OPTIONS.reduce((accumulator, status) => {
    accumulator[status] = directoryJobs.filter((job) => job.status === status).length;
    return accumulator;
  }, {}), [directoryJobs]);

  const views = JOB_VIEWS.map((view) => ({
    ...view,
    badge: view.key === 'all' ? directoryJobs.length : countsByStatus[view.key] ?? 0,
  }));

  const filteredJobs = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return directoryJobs.filter((job) => {
      if (activeView !== 'all' && job.status !== activeView) return false;
      if (!normalizedSearch) return true;
      return jobSearchText(job).includes(normalizedSearch);
    });
  }, [activeView, directoryJobs, search]);

  const selectedJob = filteredJobs.find((job) => job.id === String(selectedJobId).toLowerCase())
    ?? jobs.find((job) => job.id === String(selectedJobId).toLowerCase())
    ?? null;
  useEffect(() => {
    if (!recordRoute?.id || !recordRoute.tab || !selectedJob || directory.isLoading || directory.error) return;
    const key = jobRouteKey(selectedJob, jobs);
    if (key && key !== recordRoute.id) navigate(jobRecordUrl(key, recordRoute.tab, recordRoute.financialSection), { replace: true, state: location.state });
  }, [directory.isLoading, directory.error, jobs, location.state, navigate, recordRoute?.id, recordRoute?.tab, recordRoute?.financialSection, selectedJob]);
  const isDirectoryMode = !selectedJob && mode === 'browse';
  const isFocusedWorkspace = Boolean(selectedJob) || mode === 'create' || mode === 'edit' || Boolean(buyoutWorkspaceMode);
  useEffect(() => {
    setActiveView(jobDirectorySectionFromSearch(location.search));
  }, [location.search]);
  useEffect(() => {
    const show = isDirectoryMode && directoryType === 'jobs';
    const counts = { ...countsByStatus, all: directoryJobs.length };
    setJobsNavState(current => current.show === show && JOB_DIRECTORY_SECTIONS.every(({ key }) => current.counts[key] === counts[key])
      ? current : { show, counts });
  }, [isDirectoryMode, directoryType, countsByStatus, directoryJobs.length, setJobsNavState]);
  useEffect(() => () => setJobsNavState({ show: true, counts: {} }), [setJobsNavState]);
  const visibleCatalogueLines = useMemo(() => {
    const needle = catalogueSearch.trim().toLowerCase();
    return financialCatalogue.filter((line) => !needle || [line.division_code, financialDivisionName(line.division_code, line.division_name), line.subdivision_name, line.cost_code, financialLineDescription(line)].join(' ').toLowerCase().includes(needle));
  }, [catalogueSearch, financialCatalogue]);
  const catalogueDivisions = useMemo(() => [...new Map(financialCatalogue.map((line) => [line.division_code, { code: line.division_code, name: financialDivisionName(line.division_code, line.division_name) }])).values()]
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })), [financialCatalogue]);
  const importVisibleRows = useMemo(() => (budgetImport.preview || []).filter((row) => budgetImport.granularity === 'all' || !row.rawCode.includes('.')), [budgetImport.preview, budgetImport.granularity]);
  const importDivisions = useMemo(() => [...new Set(importVisibleRows.map((row) => row.division).filter(Boolean))].sort(), [importVisibleRows]);
  const canManageSelectedJob = canEditJobWithPermission(permissions, selectedJob, 'canManageJobs');
  const canReassignJobDivision = permissions?.role === 'Developer';
  const canApproveSelectedBudget = canEditJobWithPermission(permissions, selectedJob, 'canApproveBudget');
  const canProposeSelectedBudget = canViewFinancials && permissions.permissionSource === 'server';
  const canEditDivisionNames=canProposeSelectedBudget && selectedJob?.job_type!=='service_call';
  const isEditingDivisionNames=Boolean(selectedJob && divisionNameEditJobId===selectedJob.id && activeTab==='financials' && mode==='browse' && canEditDivisionNames);
  const financialsVersionEnabled = ['production', 'staging'].includes(import.meta.env.VITE_APP_ENV || 'production') && canViewFinancials && permissions.permissionSource === 'server';
  const showLegacyFinancials = financialsVersionEnabled && legacyFinancialsLocation === location.key;
  const isV2Billing = financialsVersionEnabled && v2BillingContext != null && v2BillingContext.jobId === selectedJob?.id;
  useEffect(() => {setLegacyFinancialsLocation(null);},[location.key,selectedJob?.id]);
  useEffect(() => {setV2BillingContext(null);},[selectedJob?.id]);
  const showFinancialsWorkspace = import.meta.env.VITE_APP_ENV === 'staging' && financialsWorkspaceJobId === selectedJob?.id && canViewFinancials && canApproveSelectedBudget;
  const showForecast = (forecastJobId === selectedJob?.id && canApproveSelectedBudget) || showFinancialsWorkspace;
  const blocker=useBlocker(({currentLocation,nextLocation})=>{
    if(currentLocation.pathname===nextLocation.pathname&&currentLocation.search===nextLocation.search)return false;
    if(showForecast||(v2FinancialsDirty&&financialSectionNavigationApproved.current!==nextLocation.pathname)||jobForm.isSaving||permitPanelState.busy
      ||budgetForm.isSaving||revenueForm.isSaving||scheduleForm.isSaving||buyoutForm.isSaving)return true;
    return activeTab==='permits'&&permitPanelState.dirty&&!permitNavigationApproved.current
      &&!window.confirm('Discard permit register edits?');
  });
  useEffect(()=>{if(blocker.state==='blocked')blocker.reset();},[blocker]);
  useEffect(()=>{setPermitPanelState({dirty:false,busy:false});},[location.key]);
  useEffect(() => { setForecastJobId(null); setFinancialsWorkspaceJobId(null); }, [selectedJob?.id, activeTab]);
  const hasActiveEdit=Boolean(v2FinancialsDirty||showForecast||budgetForm.id||isAddingBudgetLine||budgetForm.isSaving||revenueForm.id||isAddingRevenueLine||revenueForm.isSaving||buyoutWorkspaceMode||scheduleForm.id||isAddingScheduleItem||scheduleForm.isSaving||isBudgetBulkInputOpen||isBudgetImportOpen||isBudgetTemplateOpen);
  const handleDivisionNameEditorState=useCallback(state=>setDivisionNameEditor(state),[]);
  useEffect(()=>{setDivisionNameEditJobId('');setDivisionNameEditor({open:false,busy:false});},[selectedJobId]);
  useEffect(()=>{if(activeTab!=='financials'||mode!=='browse'||!canEditDivisionNames)setDivisionNameEditJobId('');},[activeTab,mode,canEditDivisionNames]);
  useEffect(()=>{if(isEditingDivisionNames)divisionNameModeRef.current?.focus();},[isEditingDivisionNames]);
  useEffect(() => {
    let active = true;
    async function loadFinancialCatalogue() {
      if (!selectedJob?.id || !canViewFinancials || permissions.permissionSource !== 'server') return;
      try {
        const token = await getSupabaseAccessToken(getToken);
        const client = createSupabaseClient(token);
        const { data, error } = await client.rpc('read_financial_catalogue',{p_include_retired:false});
        if (error) throw error;
        if (active) { setFinancialCatalogue(data?.lines || []); setFinancialMasterDivisions(data?.divisions || []); }
      } catch (error) {
        if (active) setBudgetTemplateAction((current) => ({ ...current, error }));
      }
    }
    loadFinancialCatalogue();
    window.addEventListener('northgate:financial-catalogue-updated',loadFinancialCatalogue);
    return () => { active = false; window.removeEventListener('northgate:financial-catalogue-updated',loadFinancialCatalogue); };
  }, [canViewFinancials, getToken, permissions.permissionSource, selectedJob?.id]);
  const jobDocuments = useJobDocuments({
    enabled: permissions.permissionSource === 'server' && ['overview', 'documents', 'buyout'].includes(activeTab) && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const jobBuyout = useJobBuyoutLines({
    enabled: permissions.permissionSource === 'server' && ['overview', 'buyout'].includes(activeTab) && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const buyoutLineIds = useMemo(() => jobBuyout.lines.map((line) => line.id), [jobBuyout.lines]);
  const jobBuyoutVendorQuotes = useJobBuyoutVendorQuotes({
    enabled: permissions.permissionSource === 'server' && activeTab === 'buyout' && Boolean(selectedJob?.id),
    buyoutLineIds,
  });
  const jobBudget = useJobBudgetLines({
    enabled: permissions.permissionSource === 'server' && ['financials', 'billing', 'change_orders'].includes(activeTab) && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const jobRevenue = useJobRevenueLines({
    enabled: permissions.permissionSource === 'server' && ['financials', 'billing'].includes(activeTab) && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const jobChangeOrders = useJobChangeOrders({
    enabled: permissions.permissionSource === 'server' && ['overview', 'financials', 'change_orders'].includes(activeTab) && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const sortedChangeOrders = useMemo(() => {
    if (!changeOrderSort.key) return jobChangeOrders.rows;
    const direction = changeOrderSort.direction === 'desc' ? -1 : 1;
    const valueFor = (row) => {
      if (changeOrderSort.key === 'decision_at') return row.approved_at || row.denied_at || '';
      return row[changeOrderSort.key];
    };
    return [...jobChangeOrders.rows].sort((left, right) => {
      const leftValue = valueFor(left);
      const rightValue = valueFor(right);
      if (leftValue === rightValue) return 0;
      if (leftValue === null || leftValue === undefined || leftValue === '') return 1;
      if (rightValue === null || rightValue === undefined || rightValue === '') return -1;
      if (changeOrderSort.key === 'price_amount') return (Number(leftValue) - Number(rightValue)) * direction;
      return String(leftValue).localeCompare(String(rightValue), undefined, { numeric: true, sensitivity: 'base' }) * direction;
    });
  }, [changeOrderSort, jobChangeOrders.rows]);
  const openedEstimateHandoff = useRef('');
  useEffect(() => {
    const id=location.state?.openChangeOrderId;
    if(!id||openedEstimateHandoff.current===location.key||selectedJob?.id!==location.state?.openJobId)return;
    const order=jobChangeOrders.rows.find(row=>row.id===id);
    if(order){openedEstimateHandoff.current=location.key;setChangeOrderWorkspaceOrder(order);}
  },[location.key,location.state,selectedJob?.id,jobChangeOrders.rows]);
  const sortChangeOrders = (key) => {
    setChangeOrderSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  };
  const jobChangeOrderPostings = useJobChangeOrderPostings({
    enabled: permissions.permissionSource === 'server' && ['financials', 'billing', 'change_orders'].includes(activeTab) && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const jobSchedule = useJobScheduleItems({
    enabled: permissions.permissionSource === 'server' && ['overview', 'schedule'].includes(activeTab) && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const jobTransactions = useJobTransactions({
    enabled: permissions.permissionSource === 'server' && activeTab === 'transactions' && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const jobHistory = useJobChangeHistory({
    enabled: permissions.permissionSource === 'server' && activeTab === 'history' && Boolean(selectedJob?.id),
    jobId: selectedJob?.id,
  });
  const closeoutReadiness = useMemo(() => {
    const openBuyouts = jobBuyout.lines.filter((line) => !['received', 'cancelled'].includes(line.status)).length;
    const proposedChangeOrders = jobChangeOrders.rows.filter((row) => ['potential', 'proposed', 'submitted'].includes(row.status)).length;
    const unfinishedScheduleItems = jobSchedule.items.filter((item) => item.status !== 'complete').length;
    const hasDocuments = jobDocuments.documents.length > 0;
    const isLoading = jobDocuments.isLoading || jobBuyout.isLoading || jobChangeOrders.isLoading || jobSchedule.isLoading;
    const hasError = jobDocuments.error || jobBuyout.error || jobChangeOrders.error || jobSchedule.error;
    return { openBuyouts, proposedChangeOrders, unfinishedScheduleItems, hasDocuments, isLoading, hasError };
  }, [jobBuyout, jobChangeOrders, jobDocuments, jobSchedule]);
  const jobAssignments = useJobAssignmentDirectory({
    enabled: permissions.permissionSource === 'server' && activeTab === 'assignments' && Boolean(selectedJob?.id) && canManageSelectedJob,
    jobId: selectedJob?.id,
  });

  useEffect(() => {
    if (!recordRoute && localJobId && !directory.isLoading && !jobs.some((job) => job.id === localJobId)) {
      setLocalJobId('');
    }
  }, [jobs, localJobId, recordRoute?.id, recordRoute?.slug, directory.isLoading]);

  useEffect(() => {
    const previousSelectedJobId = previousSelectedJobIdRef.current;
    previousSelectedJobIdRef.current = selectedJobId;
    if (!selectedJobId || previousSelectedJobId === selectedJobId) return;

    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.querySelector('.ng-shell__content')?.scrollTo?.({ top: 0, left: 0, behavior: 'auto' });
    });
  }, [selectedJobId]);

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'details', label: 'Details' },
    { key: 'assignments', label: 'Assignments' },
    { key: 'materials', label: 'Materials', meta: 'Deferred', visible: false },
    { key: 'buyout', label: 'Buyout', meta: 'Live' },
    { key: 'transactions', label: 'Transactions', meta: 'Live' },
    ...(canViewFinancials ? [{ key: 'financials', label: 'Financials', meta: 'Live' }] : []),
    ...(canViewFinancials ? [{ key: 'billing', label: 'Billing', meta: 'Live' }] : []),
    ...(canViewFinancials ? [{ key: 'change_orders', label: 'Change Orders', meta: 'Live' }] : []),
    { key: 'documents', label: 'Documents', meta: 'Live' },
    { key: 'permits', label: 'Permits & Inspections' },
    { key: 'schedule', label: 'Schedule', meta: 'Live' },
    { key: 'history', label: 'History', meta: 'Live' },
  ];
  const visibleTabs = useMemo(() => tabs.filter((tab) => tab.visible !== false &&
    (selectedJob?.job_type !== 'service_call' || ['overview','assignments','transactions','documents','permits','schedule','history'].includes(tab.key)))
    .map((tab) => selectedJob?.job_type === 'service_call' && tab.key === 'overview' ? {...tab,label:'Service Call'} : tab),
  [canViewFinancials,selectedJob?.job_type]);

  useEffect(() => {
    if (!recordRoute && !visibleTabs.some((tab) => tab.key === localTab)) setLocalTab('overview');
  }, [localTab, visibleTabs, recordRoute?.id, recordRoute?.slug]);

  useEffect(() => {
    if (!schedulePrintMode) return undefined;

    const printClass = `print-schedule-${schedulePrintMode}`;
    document.body.classList.add(printClass);
    const clearPrintMode = () => {
      document.body.classList.remove(printClass);
      setSchedulePrintMode('');
    };
    window.addEventListener('afterprint', clearPrintMode);
    window.setTimeout(() => window.print(), 50);

    return () => {
      window.removeEventListener('afterprint', clearPrintMode);
      document.body.classList.remove(printClass);
    };
  }, [schedulePrintMode]);

  function selectJob(job) {
    if (showForecast || v2FinancialsDirty) return;
    setIsBudgetDivisionPickerOpen(false);
    setGuidedChangeOrder(undefined);
    const url=job.job_type!=='service_call'&&jobRecordUrl(jobRouteKey(job, jobs));
    if(url){setLocalJobId('');setLocalTab('overview');navigate(url,{state:{jobsDirectory:location.pathname+location.search}});}
    else {setLocalJobId(job.id);setLocalTab('overview');}
    setMode('browse');
    setJobForm(DEFAULT_JOB_FORM);
    setJobAction({ action: '', error: null, success: '' });
    setUploadState(DEFAULT_UPLOAD_STATE);
    setDocumentCategoryFilter('');
    setDocumentSectionFilter('');
    setDocumentTagFilter('');
    setBuyoutForm(DEFAULT_BUYOUT_FORM);
    setBuyoutWorkspaceMode('');
    setBuyoutQuoteUpload(DEFAULT_BUYOUT_QUOTE_UPLOAD);
    setVendorQuoteForm(DEFAULT_VENDOR_QUOTE_FORM);
    setBudgetForm(DEFAULT_BUDGET_FORM);
    setIsAddingBudgetLine(false);
    setIsBudgetImportOpen(false);
    setBudgetImport(DEFAULT_BUDGET_IMPORT);
    setIsBudgetBulkInputOpen(false);
    setBudgetBulkInput(DEFAULT_BUDGET_BULK_INPUT);
    setBudgetTemplateAction({ key: '', error: null, success: '' });
    setScheduleForm(DEFAULT_SCHEDULE_FORM);
    setIsAddingScheduleItem(false);
  }

  function returnToJobList(confirmed=false) {
    if (showForecast || v2FinancialsDirty) return;
    if(confirmed!==true&&activeTab==='permits'&&(permitPanelState.dirty||permitPanelState.busy)){guardPermit(()=>returnToJobList(true));return;}
    setPermitPanelState({dirty:false,busy:false});
    setLocalJobId('');
    setGuidedChangeOrder(undefined);
    setLocalTab('overview');
    if(location.pathname.replace(/\/$/,'')!=='/jobs')navigate(location.state?.jobsDirectory||jobDirectorySectionUrl(activeView),{replace:true});
    setMode('browse');
    setJobForm(DEFAULT_JOB_FORM);
    setJobAction({ action: '', error: null, success: '' });
    setBudgetForm(DEFAULT_BUDGET_FORM);
    setBudgetImport(DEFAULT_BUDGET_IMPORT);
    setIsBudgetBulkInputOpen(false);
    setBudgetBulkInput(DEFAULT_BUDGET_BULK_INPUT);
    setScheduleForm(DEFAULT_SCHEDULE_FORM);
    setIsAddingScheduleItem(false);
    setBuyoutWorkspaceMode('');
    setDocumentCategoryFilter('');
    setDocumentSectionFilter('');
    setDocumentTagFilter('');
  }

  function returnToBuyoutList() {
    if (buyoutForm.isSaving) return;
    setBuyoutWorkspaceMode('');
    setBuyoutForm(DEFAULT_BUYOUT_FORM);
    setActiveTab('buyout');
  }

  useEffect(() => {
    setGuidedChangeOrder(undefined);
    setChangeOrderWorkspaceOrder(undefined);
    if(recordRoute){setLocalJobId('');setLocalTab('overview');setMode('browse');return;}
    if (location.state?.openJobId) {
      setLocalJobId(location.state.openJobId);
      setLocalTab(location.state?.openTab || 'overview');
      setMode('browse');
      return;
    }
    if (location.state?.directoryType) {
      setDirectoryType(location.state.directoryType === 'service_calls' ? 'service_calls' : 'jobs');
      returnToJobList();
      return;
    }
    if (location.state?.openJobsDirectory) returnToJobList();
    else {setLocalJobId('');setLocalTab('overview');}
  }, [location.key]);

  function startJobCreate() {
    setMode('create');
    setJobForm({ ...DEFAULT_JOB_FORM, division: permissions?.division || 'Construction' });
    setJobAction({ action: '', error: null, success: '' });
  }

  function startJobEdit() {
    if (!selectedJob || !canManageSelectedJob) return;
    setMode('edit');
    setJobForm(jobToForm(selectedJob));
    setJobAction({ action: '', error: null, success: '' });
    window.requestAnimationFrame(()=>document.querySelector('.job-create-form :is(input,select,textarea):not([disabled])')?.focus());
  }

  function startDivisionNameEdit(){
    if(!selectedJob||!canEditDivisionNames||hasActiveEdit||divisionNameEditor.open)return;
    guardPermit(()=>{setActiveTab('financials');setDivisionNameEditJobId(selectedJob.id);});
  }

  function finishDivisionNameEdit(){
    if(divisionNameEditor.open||hasActiveEdit)return;
    setDivisionNameEditJobId('');jobEditTriggerRef.current?.focus();
  }

  async function writeJobChangeLog(client, { action, recordId, beforeData, afterData, note, tableName = 'jobs' }) {
    const { error } = await client.rpc('record_client_audit_event', {
      p_table_name: tableName,
      p_record_id: recordId,
      p_action: action,
      p_before_data: beforeData,
      p_after_data: afterData,
      p_note: note,
    });

    if (error) throw error;
  }

  function buildJobPayload() {
    const jobType = jobForm.job_type === 'service_call' ? 'service_call' : 'job';

    return {
      division: jobForm.division || selectedJob?.division,
      job_number: jobNumberWithAddress(jobForm.jobNumberAutofilled && jobType==='service_call' ? '' : jobForm.job_number, jobType==='service_call' ? '' : jobForm.address_line1),
      name: jobForm.name.trim(),
      status: JOB_STATUS_OPTIONS.includes(jobForm.status) ? jobForm.status : 'active',
      description: jobForm.description.trim() || null,
      notes: jobForm.notes.trim() || null,
      address_line1: jobForm.address_line1.trim() || null,
      address_line2: jobForm.address_line2.trim() || null,
      city: jobForm.city.trim() || null,
      state: jobForm.state.trim() || null,
      postal_code: jobForm.postal_code.trim() || null,
      job_type: jobType,
      service_call_number: jobType === 'service_call' ? jobForm.service_call_number.trim() || null : null,
    };
  }

  async function handleJobCreate(event) {
    event.preventDefault();

    if (!canCreateJobs || jobForm.isSaving) return;

    const name = jobForm.name.trim();
    if (!name) {
      setJobForm((current) => ({ ...current, error: new Error('Enter a job name before saving.') }));
      return;
    }

    if (!['Construction', 'Electrical', 'Admin'].includes(jobForm.division)) {
      setJobForm((current) => ({ ...current, error: new Error('Select a division before creating the job.') }));
      return;
    }

    setJobForm((current) => ({ ...current, isSaving: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
      const payload = {
        ...buildJobPayload(),
        created_by: createdBy,
      };

      const { data, error } = await client.rpc('create_job', {
        p_division: payload.division,
        p_job_number: payload.job_number,
        p_name: payload.name,
        p_status: payload.status,
        p_description: payload.description,
        p_notes: payload.notes,
        p_address_line1: payload.address_line1,
        p_address_line2: payload.address_line2,
        p_city: payload.city,
        p_state: payload.state,
        p_postal_code: payload.postal_code,
        p_job_type: payload.job_type,
        p_service_call_number: payload.service_call_number,
        p_created_by: payload.created_by,
      });

      if (error) throw error;
      const createdJob = Array.isArray(data) ? data[0] : data;

      setJobForm({
        ...DEFAULT_JOB_FORM,
        success: `${createdJob?.name || name} created.`,
      });
      const createdUrl=createdJob?.job_type==='service_call'?null:jobRecordUrl(createdJob?.id);
      if(createdUrl){
        const priorDirectory=location.pathname+location.search;
        // This save is already committed. Let the new job open after the saving guard clears.
        setCreatedJobNavigation({url:createdUrl,priorDirectory});
      } else setLocalJobId(createdJob?.id || '');
      setActiveView(createdJob?.status || 'active');
      setActiveTab('overview');
      setMode('browse');
      setJobAction({ action: '', error: null, success: `${createdJob?.name || name} created.` });
      directory.reload();
    } catch (error) {
      console.error('Job create failed', error);
      setJobForm((current) => ({ ...current, isSaving: false, error, success: '' }));
    }
  }

  async function handleJobUpdate(event) {
    event.preventDefault();

    if (!selectedJob || !canManageSelectedJob || jobForm.isSaving) return;

    const name = jobForm.name.trim();
    if (!name) {
      setJobForm((current) => ({ ...current, error: new Error('Enter a job name before saving.') }));
      return;
    }

    const payload = buildJobPayload();
    const nextSubDivisions = canReassignJobDivision
      ? [...new Set(jobForm.sub_divisions)].filter((division) => division !== payload.division)
      : [];
    const currentSubDivisions = (selectedJob.sub_divisions || []).map((item) => item.division).sort();
    const subDivisionsChanged = canReassignJobDivision
      && JSON.stringify([...nextSubDivisions].sort()) !== JSON.stringify(currentSubDivisions);
    setJobForm((current) => ({ ...current, isSaving: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { data, error } = await client
        .from('jobs')
        .update(payload)
        .eq('id', selectedJob.id)
        .select(JOB_SELECT_FIELDS)
        .single();

      if (error) throw error;

      if (subDivisionsChanged) {
        const { error: subDivisionError } = await client.rpc('set_job_sub_divisions', {
          p_job_id: selectedJob.id,
          p_divisions: nextSubDivisions,
          p_reason: `Job access divisions updated while editing ${selectedJob.job_number || selectedJob.name || selectedJob.id}.`,
        });
        if (subDivisionError) throw subDivisionError;
      }

      await writeJobChangeLog(client, {
        action: 'update',
        recordId: selectedJob.id,
        beforeData: jobAuditSnapshot(selectedJob),
        afterData: jobAuditSnapshot(data),
        note: `Job ${selectedJob.job_number || selectedJob.name || selectedJob.id} updated.`,
      });

      setJobForm(DEFAULT_JOB_FORM);
      setJobAction({ action: '', error: null, success: `${data?.name || name} updated.` });
      if(recordRoute&&recordRoute.slug&&
         (payload.job_number!==selectedJob.job_number||payload.address_line1!==selectedJob.address_line1)){
        const url=jobRecordUrl(selectedJob.id,recordRoute.tab,recordRoute.financialSection);
        if(url)setCreatedJobNavigation({url,priorDirectory:location.state?.jobsDirectory,replace:true});
      }else if(!recordRoute)setLocalJobId(data?.id || selectedJob.id);
      setActiveView(data?.status || 'active');
      if(!recordRoute)setLocalTab('overview');
      setMode('browse');
      directory.reload();
    } catch (error) {
      console.error('Job update failed', error);
      setJobForm((current) => ({ ...current, isSaving: false, error, success: '' }));
    }
  }

  async function handleJobArchive(reason, confirmed = false) {
    if (!selectedJob || !canManageSelectedJob || jobAction.action) return;
    if (!confirmed) {
      setJobConfirmation({ kind: 'job-archive', label: jobLabel(selectedJob) });
      return;
    }

    setJobAction({ action: 'archive', error: null, success: '' });

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc('archive_job', {
        p_job_id: selectedJob.id,
        p_reason: reason?.trim() || null,
      });

      if (error) throw error;

      setLocalJobId('');
      setMode('browse');
      setLocalTab('overview');
      if(recordRoute)navigate(jobDirectorySectionUrl(activeView),{replace:true});
      setJobForm(DEFAULT_JOB_FORM);
      setJobAction({ action: '', error: null, success: `${jobLabel(selectedJob)} archived.` });
      directory.reload();
    } catch (error) {
      console.error('Job archive failed', error);
      setJobAction({ action: '', error, success: '' });
    }
  }

  async function handleDocumentUpload(event) {
    event.preventDefault();

    if (!selectedJob || !canManageSelectedJob || uploadState.isUploading) return;

    const file = uploadState.file;
    if (!file) {
      setUploadState((current) => ({ ...current, error: new Error('Choose a file before uploading.') }));
      return;
    }

    if (!selectedJob.division) {
      setUploadState((current) => ({ ...current, error: new Error('This job does not have a division, so document upload is blocked.') }));
      return;
    }

    const category = JOB_DOCUMENT_CATEGORIES.some((item) => item.key === uploadState.category)
      ? uploadState.category
      : DEFAULT_DOCUMENT_CATEGORY;
    const documentId = crypto.randomUUID();
    const storagePath = `documents/job/${selectedJob.id}/${documentId}/${sanitizeDocumentFileName(file.name)}`;
    const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';

    setUploadState((current) => ({ ...current, isUploading: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const insertPayload = {
        id: documentId,
        division: selectedJob.division,
        owner_type: 'job',
        owner_id: selectedJob.id,
        storage_path: storagePath,
        file_name: file.name,
        document_type: category,
        document_section: uploadState.section||null,
        description: uploadState.description.trim() || null,
        file_size_bytes: file.size,
        mime_type: file.type || null,
        created_by: createdBy,
      };

      const { error: insertError } = await client
        .from('documents')
        .insert(insertPayload);

      if (insertError) throw insertError;

      const { error: uploadError } = await client.storage
        .from(DOCUMENT_BUCKET)
        .upload(storagePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });

      if (uploadError) {
        await archiveFailedDocument(client, documentId, `Upload failed: ${uploadError.message}`);
        throw uploadError;
      }

      setUploadState({
        ...DEFAULT_UPLOAD_STATE,
        success: `${file.name} uploaded to ${documentCategoryLabel(category)}.`,
      });
      jobDocuments.reload();
    } catch (error) {
      console.error('Job document upload failed', error);
      setUploadState((current) => ({ ...current, isUploading: false, error, success: '' }));
    }
  }

  async function handleDocumentLink(document, action) {
    if (!document?.storage_path || documentAction.id) return;

    const targetWindow = action === 'open' ? window.open('', '_blank') : null;
    if (targetWindow) {
      targetWindow.opener = null;
      targetWindow.document.title = 'Opening document...';
      targetWindow.document.body.textContent = 'Opening document...';
    }

    setDocumentAction({ id: document.id, action, error: null });

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { data, error } = await client.storage
        .from(DOCUMENT_BUCKET)
        .createSignedUrl(document.storage_path, 300, action === 'download' ? { download: document.file_name || true } : undefined);

      if (error) throw error;
      if (!data?.signedUrl) throw new Error('Supabase did not return a signed document URL.');

      if (action === 'open') {
        if (targetWindow) {
          targetWindow.location.href = data.signedUrl;
        } else {
          window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
        }
      } else {
        const anchor = window.document.createElement('a');
        anchor.href = data.signedUrl;
        anchor.download = document.file_name || 'northgate-document';
        anchor.rel = 'noopener noreferrer';
        window.document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }

      setDocumentAction({ id: '', action: '', error: null });
    } catch (error) {
      console.error('Job document link failed', error);
      if (targetWindow && !targetWindow.closed) targetWindow.close();
      setDocumentAction({ id: '', action: '', error });
    }
  }

  async function handleDocumentArchive(document, reason, confirmed = false) {
    if (!document?.id || !selectedJob?.id || !canManageSelectedJob || documentAction.id) return;
    if (!confirmed) {
      setJobConfirmation({ kind: 'document-archive', record: document, label: document.file_name || 'this document' });
      return;
    }

    setDocumentAction({ id: document.id, action: 'archive', error: null });

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const archiveRpc = document.owner_type === 'change_order'
        ? 'archive_change_order_document'
        : 'archive_job_document';
      const { error } = await client.rpc(archiveRpc, {
        p_document_id: document.id,
        p_reason: reason?.trim() || null,
      });

      if (error) throw error;

      setJobConfirmation(null);
      setDocumentAction({ id: '', action: '', error: null });
      jobDocuments.reload();
    } catch (error) {
      console.error('Job document archive failed', error);
      setDocumentAction({ id: '', action: '', error });
    }
  }

  function buildBuyoutPayload() {
    return {
      item_description: buyoutForm.item_description.trim(),
      quantity_needed: parseOptionalNumber(buyoutForm.quantity_needed) || 1,
      status: BUYOUT_STATUS_OPTIONS.includes(buyoutForm.status) ? buyoutForm.status : 'pending',
      vendor_note: buyoutForm.vendor_note.trim() || null,
      budget_amount: parseOptionalNumber(buyoutForm.budget_amount),
      initial_value: parseOptionalNumber(buyoutForm.initial_value),
      actual_value: parseOptionalNumber(buyoutForm.actual_value),
      initial_lead_time_days: parseOptionalNumber(buyoutForm.initial_lead_time_days),
      actual_lead_time_days: parseOptionalNumber(buyoutForm.actual_lead_time_days),
      note: buyoutForm.note.trim() || null,
    };
  }

  function startBuyoutEdit(row) {
    if (!row?.id || !canManageSelectedJob) return;
    setBuyoutForm(buyoutToForm(row));
    setBuyoutWorkspaceMode('edit');
    setBuyoutAction({ id: '', action: '', error: null });
  }

  function startBuyoutCreate() {
    if (!canManageSelectedJob) return;
    setBuyoutForm(DEFAULT_BUYOUT_FORM);
    setBuyoutWorkspaceMode('create');
    setBuyoutAction({ id: '', action: '', error: null });
  }

  function resetBuyoutForm() {
    setBuyoutForm(DEFAULT_BUYOUT_FORM);
  }

  function startBuyoutQuoteUpload(line) {
    if (!line?.id || !canManageSelectedJob) return;
    setBuyoutQuoteUpload({
      ...DEFAULT_BUYOUT_QUOTE_UPLOAD,
      buyoutLine: line,
    });
  }

  function cancelBuyoutQuoteUpload() {
    if (buyoutQuoteUpload.isUploading) return;
    setBuyoutQuoteUpload(DEFAULT_BUYOUT_QUOTE_UPLOAD);
  }

  async function handleBuyoutQuoteUpload(event) {
    event.preventDefault();

    const { buyoutLine, file, note, isUploading } = buyoutQuoteUpload;
    if (!selectedJob || !buyoutLine?.id || !file || !canManageSelectedJob || isUploading) return;

    const documentId = crypto.randomUUID();
    const storagePath = `documents/job/${selectedJob.id}/${documentId}/${sanitizeDocumentFileName(file.name)}`;
    const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
    const description = [`Buyout quote: ${buyoutLine.item_description || 'Untitled buyout item'}`, note.trim()]
      .filter(Boolean)
      .join(' — ');

    setBuyoutQuoteUpload((current) => ({ ...current, isUploading: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error: insertError } = await client
        .from('documents')
        .insert({
          id: documentId,
          division: selectedJob.division,
          owner_type: 'job',
          owner_id: selectedJob.id,
          storage_path: storagePath,
          document_type: 'quotes',
          file_name: file.name,
          description,
          file_size_bytes: file.size,
          mime_type: file.type || null,
          created_by: createdBy,
        });
      if (insertError) throw insertError;

      const { error: uploadError } = await client.storage
        .from(DOCUMENT_BUCKET)
        .upload(storagePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });
      if (uploadError) {
        await archiveFailedDocument(client, documentId, `Quote upload failed: ${uploadError.message}`);
        throw uploadError;
      }

      setBuyoutQuoteUpload({
        ...DEFAULT_BUYOUT_QUOTE_UPLOAD,
        success: `${file.name} was added to Documents as a quote for ${buyoutLine.item_description || 'this buyout item'}.`,
      });
      jobDocuments.reload();
    } catch (error) {
      console.error('Buyout quote upload failed', error);
      setBuyoutQuoteUpload((current) => ({ ...current, isUploading: false, error, success: '' }));
    }
  }

  async function handleBuyoutSave(event) {
    event.preventDefault();

    if (!selectedJob || !canManageSelectedJob || buyoutForm.isSaving) return;

    if (!buyoutForm.item_description.trim()) {
      setBuyoutForm((current) => ({ ...current, error: new Error('Enter a buyout item before saving.') }));
      return;
    }

    const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
    const payload = buildBuyoutPayload();
    const existingRow = buyoutForm.id
      ? jobBuyout.lines.find((line) => line.id === buyoutForm.id)
      : null;
    setBuyoutForm((current) => ({ ...current, isSaving: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const query = buyoutForm.id
        ? client
          .from('job_buyout_lines')
          .update(payload)
          .eq('id', buyoutForm.id)
          .eq('job_id', selectedJob.id)
          .select(JOB_BUYOUT_SELECT_FIELDS)
          .single()
        : client
          .from('job_buyout_lines')
          .insert({
            ...payload,
            job_id: selectedJob.id,
            division: selectedJob.division,
            created_by: createdBy,
          })
          .select(JOB_BUYOUT_SELECT_FIELDS)
          .single();
      const { data, error } = await query;

      if (error) throw error;

      await writeJobChangeLog(client, {
        action: buyoutForm.id ? 'update' : 'create',
        recordId: data?.id || buyoutForm.id,
        beforeData: buyoutAuditSnapshot(existingRow),
        afterData: buyoutAuditSnapshot(data),
        note: `Buyout item ${data?.item_description || payload.item_description} ${buyoutForm.id ? 'updated' : 'created'}.`,
      });

      setBuyoutForm({
        ...DEFAULT_BUYOUT_FORM,
        success: `${payload.item_description} ${buyoutForm.id ? 'updated' : 'added'} in Buyout.`,
      });
      setBuyoutWorkspaceMode('');
      jobBuyout.reload();
    } catch (error) {
      console.error('Job buyout save failed', error);
      setBuyoutForm((current) => ({ ...current, isSaving: false, error, success: '' }));
    }
  }

  async function handleBuyoutStatus(row, status) {
    if (!row?.id || !selectedJob?.id || !canManageSelectedJob || buyoutAction.id) return;

    setBuyoutAction({ id: row.id, action: status, error: null });

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client
        .from('job_buyout_lines')
        .update({ status })
        .eq('id', row.id)
        .eq('job_id', selectedJob.id);

      if (error) throw error;

      await writeJobChangeLog(client, {
        action: 'update',
        recordId: row.id,
        beforeData: buyoutAuditSnapshot(row),
        afterData: buyoutAuditSnapshot({ ...row, status }),
        note: `Buyout item ${row.item_description || row.id} status changed to ${status}.`,
      });

      setBuyoutAction({ id: '', action: '', error: null });
      jobBuyout.reload();
    } catch (error) {
      console.error('Job buyout status update failed', error);
      setBuyoutAction({ id: '', action: '', error });
    }
  }

  async function handleBuyoutArchive(row, reason) {
    if (!row?.id || !selectedJob?.id || !canManageSelectedJob || buyoutAction.id) return;
    if (!reason?.trim()) {
      setJobConfirmation({ kind: 'buyout-archive', record: row, label: row.item_description || 'this buyout item' });
      return;
    }

    setBuyoutAction({ id: row.id, action: 'archive', error: null });

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc('archive_job_buyout_line', {
        p_buyout_line_id: row.id,
        p_reason: reason.trim(),
      });

      if (error) throw error;

      setBuyoutAction({ id: '', action: '', error: null });
      if (buyoutForm.id === row.id) resetBuyoutForm();
      jobBuyout.reload();
    } catch (error) {
      console.error('Job buyout archive failed', error);
      setBuyoutAction({ id: '', action: '', error });
    }
  }

  function startVendorQuoteAdd(line) {
    if (!line?.id || !canManageSelectedJob) return;
    setVendorQuoteForm({ ...DEFAULT_VENDOR_QUOTE_FORM, buyout_line_id: line.id });
  }

  function startVendorQuoteEdit(row) {
    if (!row?.id || !canManageSelectedJob) return;
    setVendorQuoteForm(vendorQuoteToForm(row));
  }

  function resetVendorQuoteForm() {
    setVendorQuoteForm(DEFAULT_VENDOR_QUOTE_FORM);
  }

  function buildVendorQuotePayload(existingRow = null) {
    const requestStatus = VENDOR_QUOTE_STATUS_OPTIONS.includes(vendorQuoteForm.request_status)
      ? vendorQuoteForm.request_status
      : 'draft';
    return {
      vendor_name: vendorQuoteForm.vendor_name.trim(),
      contact_name: vendorQuoteForm.contact_name.trim() || null,
      contact_email: vendorQuoteForm.contact_email.trim().toLowerCase() || null,
      request_status: requestStatus,
      requested_at: requestStatus === 'requested'
        ? (existingRow?.requested_at || new Date().toISOString())
        : (existingRow?.requested_at || null),
      quote_number: vendorQuoteForm.quote_number.trim() || null,
      quoted_amount: parseOptionalNumber(vendorQuoteForm.quoted_amount) || 0,
      original_lead_time_days: parseOptionalNumber(vendorQuoteForm.original_lead_time_days),
      current_lead_time_days: parseOptionalNumber(vendorQuoteForm.current_lead_time_days),
      valid_until: vendorQuoteForm.valid_until || null,
      document_id: vendorQuoteForm.document_id || null,
      note: vendorQuoteForm.note.trim() || null,
      updated_at: new Date().toISOString(),
    };
  }

  async function handleVendorQuoteSave(event) {
    event.preventDefault();
    if (!vendorQuoteForm.buyout_line_id || !canManageSelectedJob || vendorQuoteForm.isSaving) return;
    if (!vendorQuoteForm.vendor_name.trim()) {
      setVendorQuoteForm((current) => ({ ...current, error: new Error('Enter the vendor name before saving.') }));
      return;
    }

    const existingRow = vendorQuoteForm.id
      ? jobBuyoutVendorQuotes.rows.find((row) => row.id === vendorQuoteForm.id)
      : null;
    const payload = buildVendorQuotePayload(existingRow);
    const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
    setVendorQuoteForm((current) => ({ ...current, isSaving: true, error: null, success: '' }));
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const query = vendorQuoteForm.id
        ? client.from('job_buyout_vendor_quotes').update(payload).eq('id', vendorQuoteForm.id).select('*').single()
        : client.from('job_buyout_vendor_quotes').insert({
          ...payload,
          buyout_line_id: vendorQuoteForm.buyout_line_id,
          created_by: createdBy,
        }).select('*').single();
      const { data, error } = await query;
      if (error) throw error;

      await writeJobChangeLog(client, {
        action: vendorQuoteForm.id ? 'update' : 'create',
        recordId: data.id,
        beforeData: vendorQuoteAuditSnapshot(existingRow),
        afterData: vendorQuoteAuditSnapshot(data),
        note: `Vendor quote for ${data.vendor_name} ${vendorQuoteForm.id ? 'updated' : 'created'}.`,
        tableName: 'job_buyout_vendor_quotes',
      });
      setVendorQuoteForm({
        ...DEFAULT_VENDOR_QUOTE_FORM,
        buyout_line_id: data.buyout_line_id,
        success: `${data.vendor_name} quote saved.`,
      });
      jobBuyoutVendorQuotes.reload();
    } catch (error) {
      console.error('Buyout vendor quote save failed', error);
      setVendorQuoteForm((current) => ({ ...current, isSaving: false, error, success: '' }));
    }
  }

  async function handleVendorQuoteAward(row, reason) {
    if (!row?.id || !canManageSelectedJob || !reason?.trim()) {
      if (row?.id) setJobConfirmation({ kind: 'buyout-award', record: row, label: row.vendor_name || 'this vendor quote' });
      return;
    }
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc('award_job_buyout_quote', {
        p_quote_id: row.id,
        p_reason: reason.trim(),
      });
      if (error) throw error;
      setVendorQuoteForm((current) => current.buyout_line_id === row.buyout_line_id
        ? { ...current, success: `${row.vendor_name} was awarded. The buyout item is now Ordered.` }
        : current);
      jobBuyoutVendorQuotes.reload();
      jobBuyout.reload();
    } catch (error) {
      console.error('Buyout award failed', error);
      setVendorQuoteForm((current) => ({ ...current, error }));
    }
  }

  function buildBudgetPayload() {
    const budgetAmount = parseOptionalNumber(budgetForm.budget_amount) || 0;
    const forecastFinalAmount = parseOptionalNumber(budgetForm.forecast_final_amount);

    return {
      category: BUDGET_CATEGORY_OPTIONS.includes(budgetForm.category) ? budgetForm.category : 'other',
      is_protected_financial: budgetForm.is_protected_financial === true,
      cost_code: budgetForm.cost_code.trim() || null,
      description: budgetForm.description.trim(),
      current_budget_override_amount: budgetForm.current_budget_override_amount === '' ? null : Number(budgetForm.current_budget_override_amount),
      budget_amount: budgetAmount,
      budget_change_amount: parseOptionalNumber(budgetForm.budget_change_amount) || 0,
      actual_cost_amount: parseOptionalNumber(budgetForm.actual_cost_amount) || 0,
      committed_cost_amount: parseOptionalNumber(budgetForm.committed_cost_amount) || 0,
      forecast_to_complete_amount: parseOptionalNumber(budgetForm.forecast_to_complete_amount) || 0,
      forecast_final_amount: forecastFinalAmount === null ? budgetAmount : forecastFinalAmount,
      schedule_of_values_amount: parseOptionalNumber(budgetForm.schedule_of_values_amount) || 0,
      note: budgetForm.note.trim() || null,
      ...(isAddingBudgetLine?{is_job_only_custom:budgetForm.is_job_only_custom===true || !financialCatalogue.some(row=>row.cost_code.toUpperCase()===budgetForm.cost_code.trim().toUpperCase()),
        ...(!budgetForm.is_job_only_custom?{catalogue_line_id:financialCatalogue.find(row=>row.cost_code.toUpperCase()===budgetForm.cost_code.trim().toUpperCase())?.id || null}:{})}:{}),
    };
  }

  function startBudgetEdit(row, focusField = '') {
    if (!row?.id || !canProposeSelectedBudget) return;
    setIsBudgetDivisionPickerOpen(false);
    setIsAddingBudgetLine(false);
    setBudgetEditFocusField(focusField);
    setBudgetForm(budgetToForm(row));
  }

  function startBudgetAdd(context) {
    if (!canProposeSelectedBudget || !context || context.action==='blocked' || isAddingBudgetLine || budgetForm.isSaving || budgetForm.id) return;
    if(context.action==='choose'){setIsBudgetDivisionPickerOpen(true);return;}
    setIsBudgetDivisionPickerOpen(false);
    setBudgetEditFocusField('description');
    setBudgetForm({
      ...DEFAULT_BUDGET_FORM,
      project_division_id: context.projectDivisionId || '',
      project_division: context.projectDivision,
      division_context: context,
    });
    setIsAddingBudgetLine(true);
    setCollapsedBudgetDivisions((current) => ({ ...current, [context.key]: false }));
  }

  function resetBudgetForm() {
    setBudgetForm(DEFAULT_BUDGET_FORM);
    setIsAddingBudgetLine(false);
    setBudgetEditFocusField('');
  }

  async function handleBudgetSave(event, confirmedReason = '') {
    event?.preventDefault?.();

    if (!selectedJob || !canProposeSelectedBudget || budgetForm.isSaving) return;

    if (!budgetForm.description.trim()) {
      setBudgetForm((current) => ({ ...current, error: new Error('Enter a budget description before saving.') }));
      return;
    }

    const basePayload = buildBudgetPayload();
    const existingRow = budgetForm.id
      ? jobBudget.lines.find((line) => line.id === budgetForm.id)
      : null;
    const reason = confirmedReason || budgetForm.change_reason.trim();
    if (requiresAuditReason({ action: existingRow ? 'update' : 'create', workflow: 'financial.routine',
      protectedChange: budgetProtectedFieldsChanged(existingRow, basePayload) }) && !reason) {
      setBudgetReasonOpen(true);
      return;
    }

    setBudgetForm((current) => ({ ...current, isSaving: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const projectDivisionId = existingRow?.project_division_id || budgetForm.project_division_id || null;
      if (!budgetForm.id) {
        const context=budgetForm.division_context;
        if(!context)throw new Error('Choose a division by using its Add Line button.');
        const invalid=validateFinancialDivisionEntry(context,basePayload);
        if(invalid)throw new Error(invalid);
        const fresh=createFinancialDivisionResolver({rows:jobBudget.lines,projectDivisions:jobBudget.divisions,catalogueDivisions:financialMasterDivisions}).resolve({...basePayload,project_division_id:projectDivisionId});
        if(fresh.action!=='add'||fresh.key!==context.key||fresh.projectDivisionId!==context.projectDivisionId)throw new Error(fresh.disabledReason||'The division changed. Cancel this draft and choose the division again.');
      }
      const payload = { ...basePayload, project_division_id: projectDivisionId };
      const line = { ...payload, id: budgetForm.id || null,
        ...(existingRow ? { expected_updated_at: budgetForm.expected_updated_at } : {}) };
      if (canApproveSelectedBudget) {
        const { error } = await client.rpc('save_job_financial_batch', {
          p_job_id: selectedJob.id,
          p_lines: [line],
          p_reason: reason || null,
        });
        if (error) throw error;
      } else {
        const { data: savedCopy, error: saveError } = await client.rpc('save_v5_job_financial_proposal', {
          p_request_id: crypto.randomUUID(),
          p_working_copy_id: null,
          p_expected_version: null,
          p_job_id: selectedJob.id,
          p_lines: [line],
        });
        if (saveError) throw saveError;
        const { error: submitError } = await client.rpc('submit_v5_job_financial_proposal', {
          p_request_id: crypto.randomUUID(),
          p_working_copy_id: savedCopy.id,
          p_expected_version: savedCopy.version,
          p_reason: reason || null,
        });
        if (submitError) throw submitError;
      }

      setBudgetForm({
        ...DEFAULT_BUDGET_FORM,
        success: canApproveSelectedBudget
          ? `${payload.description} ${budgetForm.id ? 'updated' : 'added'} in Financials.`
          : `${payload.description} was submitted for financial review.`,
      });
      setIsAddingBudgetLine(false);
      setBudgetReasonOpen(false);
      setBudgetEditFocusField('');
      jobBudget.reload();
    } catch (error) {
      console.error('Job budget save failed', error);
      setBudgetForm((current) => ({ ...current, isSaving: false, error, success: '' }));
    }
  }

  async function handleBudgetArchive(row, reason) {
    if (!row?.id || !selectedJob?.id || !canApproveSelectedBudget) return;
    if (!reason?.trim()) {
      setJobConfirmation({ kind: 'budget-archive', record: row, label: row.description || 'this financial line' });
      return;
    }

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc('archive_job_budget_line', {
        p_budget_line_id: row.id,
        p_reason: reason.trim(),
      });

      if (error) throw error;

      if (budgetForm.id === row.id) resetBudgetForm();
      jobBudget.reload();
    } catch (error) {
      console.error('Job budget archive failed', error);
      setBudgetForm((current) => ({ ...current, error, success: '' }));
    }
  }

  async function handleEmptyFinancialDelete(kind, row, confirmed = false) {
    if (!row?.id || !selectedJob?.id || !canApproveSelectedBudget) return;
    if (!confirmed) {
      setJobConfirmation({ kind, record: row, label: row.description || (kind === 'budget-delete' ? 'this financial line' : 'this SOV line') });
      return;
    }
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc(kind === 'budget-delete' ? 'delete_empty_job_budget_line' : 'delete_empty_job_sov_line', {
        [kind === 'budget-delete' ? 'p_budget_line_id' : 'p_revenue_line_id']: row.id,
      });
      if (error) throw error;
      if (kind === 'budget-delete') {
        if (budgetForm.id === row.id) resetBudgetForm();
        jobBudget.reload();
      } else {
        if (revenueForm.id === row.id) resetRevenueForm();
        jobRevenue.reload();
      }
    } catch (error) {
      if (kind === 'budget-delete') setBudgetForm((current) => ({ ...current, error, success: '' }));
      else setRevenueForm((current) => ({ ...current, error, success: '' }));
    }
  }

  function buildRevenuePayload() {
    return {
      sov_line: revenueForm.sov_line.trim() || null,
      is_protected_financial: revenueForm.is_protected_financial === true,
      description: revenueForm.description.trim(),
      scheduled_value_amount: parseOptionalNumber(revenueForm.scheduled_value_amount) || 0,
      approved_change_amount: parseOptionalNumber(revenueForm.approved_change_amount) || 0,
      billed_to_date_amount: parseOptionalNumber(revenueForm.billed_to_date_amount) || 0,
      note: revenueForm.note.trim() || null,
    };
  }

  function startRevenueEdit(row, focusField = '') {
    if (!row?.id || !canProposeSelectedBudget) return;
    setIsAddingRevenueLine(false);
    setRevenueEditFocusField(focusField);
    setRevenueForm(revenueToForm(row));
  }

  function startRevenueAdd() {
    if (!canProposeSelectedBudget) return;
    setRevenueEditFocusField('');
    setRevenueForm(DEFAULT_REVENUE_FORM);
    setIsAddingRevenueLine(true);
  }

  function resetRevenueForm() {
    setRevenueForm(DEFAULT_REVENUE_FORM);
    setIsAddingRevenueLine(false);
    setRevenueEditFocusField('');
  }

  async function handleRevenueSave(event) {
    event?.preventDefault?.();

    if (!selectedJob || !canProposeSelectedBudget || revenueForm.isSaving) return;

    if (!revenueForm.description.trim()) {
      setRevenueForm((current) => ({ ...current, error: new Error('Enter an SOV description before saving.') }));
      return;
    }

    const payload = buildRevenuePayload();
    setRevenueForm((current) => ({ ...current, isSaving: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const line = {
        ...payload,
        id: revenueForm.id || null,
        ...(revenueForm.id ? { expected_updated_at: revenueForm.expected_updated_at } : {}),
      };
      if (canApproveSelectedBudget) {
        const { error } = await client.rpc('apply_job_sov_line_change', {
          p_job_id: selectedJob.id,
          p_line: line,
          p_operation: 'upsert',
          p_reason: revenueForm.change_reason.trim() || null,
        });
        if (error) throw error;
      } else {
        const { data: savedCopy, error: saveError } = await client.rpc('save_v5_job_sov_proposal', {
          p_request_id: crypto.randomUUID(),
          p_working_copy_id: null,
          p_expected_version: null,
          p_job_id: selectedJob.id,
          p_operation: 'upsert',
          p_line: line,
        });
        if (saveError) throw saveError;
        const { error: submitError } = await client.rpc('submit_v5_job_sov_proposal', {
          p_request_id: crypto.randomUUID(),
          p_working_copy_id: savedCopy.id,
          p_expected_version: savedCopy.version,
          p_reason: revenueForm.change_reason.trim() || null,
        });
        if (submitError) throw submitError;
      }

      setRevenueForm({
        ...DEFAULT_REVENUE_FORM,
        success: canApproveSelectedBudget
          ? `${payload.description} ${revenueForm.id ? 'updated' : 'added'} in Billing.`
          : `${payload.description} was submitted for Billing review.`,
      });
      setIsAddingRevenueLine(false);
      setRevenueEditFocusField('');
      jobRevenue.reload();
    } catch (error) {
      console.error('Job revenue save failed', error);
      setRevenueForm((current) => ({ ...current, isSaving: false, error, success: '' }));
    }
  }

  async function handleRevenueArchive(row, reason) {
    if (!row?.id || !selectedJob?.id || !canProposeSelectedBudget) return;
    if (!reason?.trim()) {
      setJobConfirmation({ kind: 'revenue-archive', record: row, label: row.description || 'this revenue line' });
      return;
    }

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const line = {
        id: row.id,
        expected_updated_at: row.updated_at,
        sov_line: row.sov_line,
        description: row.description,
        scheduled_value_amount: row.scheduled_value_amount,
        approved_change_amount: row.approved_change_amount,
        billed_to_date_amount: row.billed_to_date_amount,
        note: row.note,
        is_protected_financial: row.is_protected_financial === true,
      };
      if (canApproveSelectedBudget) {
        const { error } = await client.rpc('apply_job_sov_line_change', {
          p_job_id: selectedJob.id, p_line: line, p_operation: 'archive', p_reason: reason.trim(),
        });
        if (error) throw error;
      } else {
        const { data: savedCopy, error: saveError } = await client.rpc('save_v5_job_sov_proposal', {
          p_request_id: crypto.randomUUID(), p_working_copy_id: null, p_expected_version: null,
          p_job_id: selectedJob.id, p_operation: 'archive', p_line: line,
        });
        if (saveError) throw saveError;
        const { error: submitError } = await client.rpc('submit_v5_job_sov_proposal', {
          p_request_id: crypto.randomUUID(), p_working_copy_id: savedCopy.id,
          p_expected_version: savedCopy.version, p_reason: reason.trim(),
        });
        if (submitError) throw submitError;
      }

      if (revenueForm.id === row.id) resetRevenueForm();
      jobRevenue.reload();
    } catch (error) {
      console.error('Job revenue archive failed', error);
      setRevenueForm((current) => ({ ...current, error, success: '' }));
    }
  }

  async function handleBudgetTemplateUse(template) {
    if (!selectedJob || !canApproveSelectedBudget || budgetTemplateAction.key) return;

    setBudgetTemplateAction({ key: template.key, error: null, success: '' });
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
      const { data: existingDivisions, error: divisionLoadError } = await client
        .from('job_budget_divisions')
        .select('id, code, name, sort_order')
        .eq('job_id', selectedJob.id)
        .is('archived_at', null);
      if (divisionLoadError) throw divisionLoadError;

      const templateDivisions = template.divisions || [];
      const divisionByCode = new Map((existingDivisions ?? []).filter((division) => division.code).map((division) => [division.code, division]));
      const missingDivisions = templateDivisions.filter((division) => !divisionByCode.has(division.code));
      if (missingDivisions.length) {
        const { data: createdDivisions, error: divisionCreateError } = await client
          .from('job_budget_divisions')
          .insert(missingDivisions.map((division) => ({ job_id: selectedJob.id, ...division })))
          .select('id, code, name, sort_order');
        if (divisionCreateError) throw divisionCreateError;
        (createdDivisions ?? []).forEach((division) => divisionByCode.set(division.code, division));
      }

      const existingByCostCode = new Map(jobBudget.lines.filter((line) => line.cost_code).map((line) => [normalizeCostCode(line.cost_code), line]));
      const templateLines = template.lines.map((line) => {
        const code = String(line.cost_code || '').match(/^\d{2}/)?.[0] || '';
        return { ...line, project_division_id: divisionByCode.get(code)?.id || null };
      });
      const linesToCreate = templateLines.filter((line) => !existingByCostCode.has(normalizeCostCode(line.cost_code)));
      const linesToUpdate = templateLines.filter((line) => {
        const existing = existingByCostCode.get(normalizeCostCode(line.cost_code));
        return existing && (existing.description !== line.description || existing.category !== line.category || existing.project_division_id !== line.project_division_id);
      });
      const unchangedCount = templateLines.length - linesToCreate.length - linesToUpdate.length;

      if (!linesToCreate.length && !linesToUpdate.length && !missingDivisions.length) {
        setBudgetTemplateAction({ key: '', error: null, success: `${template.name} is already applied to this job.` });
        return;
      }

      if (!window.confirm(`Use ${template.name}? This will add ${missingDivisions.length} project division${missingDivisions.length === 1 ? '' : 's'}, add ${linesToCreate.length} financial line${linesToCreate.length === 1 ? '' : 's'}, and align ${linesToUpdate.length} existing line${linesToUpdate.length === 1 ? '' : 's'} to the template without changing any financial amounts.${unchangedCount ? ` ${unchangedCount} matching line${unchangedCount === 1 ? '' : 's'} will be left unchanged.` : ''}`)) {
        setBudgetTemplateAction({ key: '', error: null, success: '' });
        return;
      }

      const alignmentReason = linesToUpdate.length
        ? window.prompt('Why are these existing financial descriptions/categories being aligned? One reason covers this template batch.')
        : null;
      if (linesToUpdate.length && !alignmentReason?.trim()) {
        setBudgetTemplateAction({ key: '', error: null, success: '' });
        return;
      }
      const changes = [
        ...linesToCreate.map((line) => ({
          category: line.category, cost_code: line.cost_code, description: line.description,
          project_division_id: line.project_division_id, budget_amount: 0,
          note: `Created from template: ${template.name}`,
        })),
        ...linesToUpdate.map((line) => {
          const existing = existingByCostCode.get(normalizeCostCode(line.cost_code));
          return { id: existing.id, expected_updated_at: existing.updated_at,
            category: line.category, description: line.description, project_division_id: line.project_division_id };
        }),
      ];
      if (changes.length) {
        const { error } = await client.rpc('save_job_financial_batch', {
          p_job_id: selectedJob.id, p_lines: changes, p_reason: alignmentReason?.trim() || null,
        });
        if (error) throw error;
      }
      const createdRows = linesToCreate;
      const updatedRows = linesToUpdate;

      setBudgetTemplateAction({
        key: '',
        error: null,
        success: `${missingDivisions.length} project division${missingDivisions.length === 1 ? '' : 's'} added, ${createdRows.length} financial line${createdRows.length === 1 ? '' : 's'} added, and ${updatedRows.length} existing line${updatedRows.length === 1 ? '' : 's'} aligned from ${template.name}. Financial amounts were not changed.`,
      });
      jobBudget.reload();
    } catch (error) {
      console.error('Budget template apply failed', error);
      setBudgetTemplateAction({ key: '', error, success: '' });
    }
  }

  async function applySelectedCatalogueLines() {
    if (!selectedJob || !canApproveSelectedBudget || budgetTemplateAction.key) return;
    if (!catalogueSelectedIds.length) {
      setBudgetTemplateAction({ key: '', error: new Error('Select at least one financial line from the catalogue.'), success: '' });
      return;
    }
    if (!window.confirm(`Add or align ${catalogueSelectedIds.length} selected catalogue line${catalogueSelectedIds.length === 1 ? '' : 's'}? Existing financial amounts will not be changed.`)) return;
    setBudgetTemplateAction({ key: 'catalogue', error: null, success: '' });
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const needsAlignmentReason = financialCatalogue.filter((line) => catalogueSelectedIds.includes(line.id))
        .some((line) => jobBudget.lines.some((existing) => normalizeCostCode(existing.cost_code) === normalizeCostCode(line.cost_code)));
      const reason = needsAlignmentReason ? window.prompt('Why are you aligning existing financial lines with the catalogue?') : null;
      if (needsAlignmentReason && !reason?.trim()) {
        setBudgetTemplateAction({ key: '', error: null, success: '' });
        return;
      }
      const { data, error } = await client.rpc('apply_financial_catalogue_to_job', {
        p_job_id: selectedJob.id,
        p_catalogue_ids: catalogueSelectedIds,
        p_reason: reason?.trim() || null,
      });
      if (error) throw error;
      const addedDivisions = Number(data?.divisions_added || 0);
      const addedLines = Number(data?.lines_added || 0);
      const alignedLines = Number(data?.lines_aligned || 0);
      setBudgetTemplateAction({ key: '', error: null, success: addedDivisions + addedLines + alignedLines === 0
        ? 'All selected template lines are already present and aligned. No financial values were changed.'
        : `${addedDivisions} project division(s) added, ${addedLines} financial line(s) added, and ${alignedLines} existing line(s) aligned. Financial values were preserved.` });
      setCatalogueSelectedIds([]);
      setIsBudgetTemplateOpen(false);
      jobBudget.reload();
    } catch (error) {
      setBudgetTemplateAction({ key: '', error, success: '' });
    }
  }

  async function saveJobForecast(jobId, patches) {
    if (patches === null) {jobBudget.reload();return;}
    if (!canApproveSelectedBudget || selectedJob?.id !== jobId) {
      throw new Error('Open the job again before saving forecasts.');
    }
    const token = await getSupabaseAccessToken(getToken);
    const client = createSupabaseClient(token);
    const { error } = await client.rpc('save_job_financial_batch', {
      p_job_id: jobId, p_lines: patches, p_reason: null,
    });
    if (error) throw error;
    jobBudget.reload();
  }

  async function handleBudgetBulkInput(event) {
    event.preventDefault();

    if (!selectedJob || !canApproveSelectedBudget || budgetBulkInput.isSaving) return;

    let rows;
    try {
      rows = parseBulkBudgetRows(budgetBulkInput.text);
    } catch (error) {
      setBudgetBulkInput((current) => ({ ...current, error, success: '' }));
      return;
    }

    if (!rows.length) {
      setBudgetBulkInput((current) => ({ ...current, error: new Error('No usable budget rows were found.'), success: '' }));
      return;
    }

    setBudgetBulkInput((current) => ({ ...current, isSaving: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const existingByKey = new Map(jobBudget.lines.map((line) => [budgetLineMatchKey(line), line]));
      const keys = rows.map(budgetLineMatchKey);
      if (new Set(keys).size !== keys.length) throw new Error('Remove duplicate cost-code/description rows before saving.');
      const changes = rows.map(({ rowNumber, ...row }) => {
        const existing = existingByKey.get(budgetLineMatchKey(row));
        const catalogue=financialCatalogue.find(item=>item.cost_code.toUpperCase()===String(row.cost_code||'').toUpperCase());
        return { ...row, id: existing?.id || null,
          ...(existing ? { expected_updated_at: existing.updated_at } : {is_job_only_custom:!catalogue,catalogue_line_id:catalogue?.id||null}) };
      });
      const reasonChecks = changes.map((change) => ({
        requiresReason: budgetProtectedFieldsChanged(existingByKey.get(budgetLineMatchKey(change)), change),
        reason: change.reason,
      }));
      if (!hasReasonCoverage(reasonChecks, budgetBulkInput.reason)) {
        throw new Error('Protected changes need a batch reason or a Reason column on each affected row.');
      }
      const { error } = await client.rpc('save_job_financial_batch', {
        p_job_id: selectedJob.id, p_lines: changes, p_reason: budgetBulkInput.reason.trim() || null,
      });
      if (error) throw error;
      const createdCount = changes.filter((line) => !line.id).length;
      const updatedCount = changes.length - createdCount;

      setBudgetBulkInput({
        ...DEFAULT_BUDGET_BULK_INPUT,
        success: `${createdCount} financial line${createdCount === 1 ? '' : 's'} added and ${updatedCount} updated.`,
      });
      jobBudget.reload();
    } catch (error) {
      console.error('Bulk budget input failed', error);
      setBudgetBulkInput((current) => ({ ...current, isSaving: false, error, success: '' }));
    }
  }

  async function saveChangeOrder() {
    if (!selectedJob || !permissions?.canManageChangeOrders || !changeOrderForm.co_number.trim() || !changeOrderForm.title.trim() || !changeOrderForm.reason.trim()) return;
    try {
      setChangeOrderForm((current) => ({ ...current, isSaving: true }));
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
      const allocations = [];
      for (const allocation of changeOrderForm.allocations.filter((item) => item.budget_line_id && Number(item.amount || 0) > 0)) {
        let budgetLine = jobBudget.lines.find((line) => line.id === allocation.budget_line_id);
        if (allocation.budget_line_id.startsWith('co-division:')) {
          const divisionParts = allocation.budget_line_id.split(':');
          const projectDivisionId = divisionParts[1] === 'project' ? divisionParts[2] : null;
          const selectedCode = divisionParts[1] === 'project' ? divisionParts[3] : divisionParts[2];
          const divisionLine = jobBudget.lines.find((line) => projectDivisionId ? (line.project_division_id || line.project_division?.id) === projectDivisionId : String(line.cost_code || '').startsWith(selectedCode));
          const code = selectedCode || divisionLine?.project_division?.code || String(divisionLine?.cost_code || '').match(/^\d{2}/)?.[0];
          const name = resolvedDivisionName(divisionLine?.project_division) || divisionLine?._financialName?.catalogue_division_name || PROJECT_DIVISION_NAMES[code] || `Division ${code}`;
          if (!code) throw new Error('Choose a project division before adding its change-order line.');
          budgetLine = jobBudget.lines.find((line) => (projectDivisionId ? line.project_division_id === projectDivisionId : !line.project_division_id) && line.cost_code === `${code}.CO`);
          if (!budgetLine) {
            const { data, error } = await client.from('job_budget_lines').insert({ job_id: selectedJob.id, division: selectedJob.division, project_division_id: projectDivisionId, category: 'other', cost_code: `${code}.CO`, description: `${name} Change Orders`, budget_amount: 0, budget_change_amount: 0, actual_cost_amount: 0, committed_cost_amount: 0, forecast_to_complete_amount: 0, forecast_final_amount: 0, schedule_of_values_amount: 0, note: 'System-managed change-order allocation line.', created_by: createdBy }).select(JOB_BUDGET_SELECT_FIELDS).single();
            if (error) throw error;
            budgetLine = data;
          }
        }
        allocations.push({ budget_line_id: budgetLine.id, project_division_id: budgetLine.project_division_id || null, amount: Number(allocation.amount || 0) });
      }
      const allocationTotal = allocations.reduce((total, allocation) => total + allocation.amount, 0);
      const priceAmount = Number(changeOrderForm.price_amount || 0);
      if (changeOrderForm.status === 'approved' && allocationTotal !== priceAmount) {
        throw new Error('Approved change-order allocations must equal the approved price.');
      }
      const isNewChangeOrder = changeOrderForm.id === '__new_change_order__';
      if (!isNewChangeOrder && allocations.length) {
        const { error: allocationError } = await client.rpc('save_change_order_allocations', {
          p_change_order_id: changeOrderForm.id,
          p_allocations: allocations,
          p_reason: changeOrderForm.reason.trim(),
        });
        if (allocationError) throw allocationError;
      }
      const { data, error } = await client.rpc('save_job_change_order', {
        p_change_order_id: isNewChangeOrder ? null : changeOrderForm.id, p_job_id: selectedJob.id, p_division: selectedJob.division,
        p_co_number: changeOrderForm.co_number.trim(), p_title: changeOrderForm.title.trim(), p_description: changeOrderForm.description || null,
        p_price_amount: Number(changeOrderForm.price_amount || 0), p_cost_amount: Number(changeOrderForm.cost_amount || 0), p_status: changeOrderForm.status, p_reason: changeOrderForm.reason.trim(),
        p_project_division_id: null,
        p_budget_line_id: null,
      });
      if (error) throw error;
      const savedChangeOrder = Array.isArray(data) ? data[0] : data;
      if (isNewChangeOrder && allocations.length && savedChangeOrder?.id) {
        const { error: allocationError } = await client.rpc('save_change_order_allocations', {
          p_change_order_id: savedChangeOrder.id,
          p_allocations: allocations,
          p_reason: changeOrderForm.reason.trim(),
        });
        if (allocationError) throw allocationError;
      }
      const file = changeOrderForm.document_file;
      if (file && savedChangeOrder?.id) {
        const documentId = crypto.randomUUID();
        const storagePath = `documents/change_order/${savedChangeOrder.id}/${documentId}/${sanitizeDocumentFileName(file.name)}`;
        const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
        const { error: insertError } = await client
          .from('documents')
          .insert({
            id: documentId,
            division: selectedJob.division,
            owner_type: 'change_order',
            owner_id: savedChangeOrder.id,
            storage_path: storagePath,
            file_name: file.name,
            document_type: 'change_orders',
            description: changeOrderForm.document_description.trim() || `Attached to change order ${changeOrderForm.co_number.trim()}`,
            file_size_bytes: file.size,
            mime_type: file.type || null,
            created_by: createdBy,
          });

        if (insertError) throw insertError;

        const { error: uploadError } = await client.storage
          .from(DOCUMENT_BUCKET)
          .upload(storagePath, file, {
            contentType: file.type || 'application/octet-stream',
            upsert: false,
          });

        if (uploadError) {
          await archiveFailedDocument(client, documentId, `Upload failed: ${uploadError.message}`);
          throw uploadError;
        }
      }
      setChangeOrderForm(DEFAULT_CHANGE_ORDER_FORM);
      jobChangeOrders.reload();
      jobDocuments.reload();
      jobBudget.reload();
    } catch (error) {
      console.error('Change order create failed', error);
      setChangeOrderForm((current) => ({ ...current, isSaving: false })); setJobAction({ action: '', error, success: '' });
    }
  }

  function startSovAllocation(changeOrder) {
    setSovAllocationForm({ changeOrder, allocations: [{ revenue_line_id: '', amount: String(changeOrder.price_amount || ''), new_description: '' }], reason: '', isSaving: false, error: null });
  }

  async function saveSovAllocation(event) {
    event.preventDefault();
    const { changeOrder, allocations, reason, isSaving } = sovAllocationForm;
    if (!changeOrder?.id || isSaving) return;
    const payload = allocations.filter((item) => Number(item.amount || 0) > 0).map((item) => ({ revenue_line_id: item.revenue_line_id || null, new_description: item.new_description || null, amount: Number(item.amount) }));
    const total = payload.reduce((sum, item) => sum + item.amount, 0);
    if (!reason.trim() || total !== Number(changeOrder.price_amount || 0)) {
      setSovAllocationForm((current) => ({ ...current, error: new Error('Provide an audit reason and allocate exactly the approved price.') }));
      return;
    }
    setSovAllocationForm((current) => ({ ...current, isSaving: true, error: null }));
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc('save_change_order_sov_allocations', { p_change_order_id: changeOrder.id, p_allocations: payload, p_reason: reason.trim() });
      if (error) throw error;
      setSovAllocationForm({ changeOrder: null, allocations: [], reason: '', isSaving: false, error: null });
      jobRevenue.reload();
    } catch (error) {
      setSovAllocationForm((current) => ({ ...current, isSaving: false, error }));
    }
  }

  async function previewBudgetImport(file) {
    setBudgetImport((current) => ({ ...current, file, preview: null, selectedCodes: [], uploadedDocument: null, isParsing: Boolean(file), error: null, success: '' }));
    if (!file) return;
    try {
      const text = await extractImportTextFromFile(file);
      const rows = buildFinancialImportPreview({ sourceRows: parseDelimitedText(text), text, financialLines: jobBudget.lines });
      setBudgetImport((current) => current.file !== file ? current : ({ ...current, preview: rows, selectedCodes: rows.filter((row) => row.matches.length === 1).map((row) => row.code), isParsing: false }));
    } catch (error) {
      setBudgetImport((current) => current.file !== file ? current : ({ ...current, isParsing: false, error }));
    }
  }

  async function handleBudgetImport(event) {
    event.preventDefault();
    if (!selectedJob || !canApproveSelectedBudget || budgetImport.isImporting || !budgetImport.preview) return;
    const chosenRows = budgetImport.preview.filter((row) => budgetImport.selectedCodes.includes(row.code)
      && (budgetImport.granularity === 'all' || !row.rawCode.includes('.')));
    if (!chosenRows.length) {
      setBudgetImport((current) => ({ ...current, error: new Error('Select at least one matching report line to import.') }));
      return;
    }
    if (!budgetImport.fields.estimate && !budgetImport.fields.actual) {
      setBudgetImport((current) => ({ ...current, error: new Error('Choose Estimated Costs or Actual Costs to import. Revenue is preview-only until its Billing/SOV destination is confirmed.') }));
      return;
    }
    const changes = chosenRows.flatMap((row) => {
      if (row.matches.length !== 1) return [];
      const line = row.matches[0];
      const change = { id: line.id, expected_updated_at: line.updated_at,
        source: { kind: 'cost-report-import', file_name: budgetImport.file.name, cost_code: row.rawCode } };
      if (budgetImport.fields.estimate && row.estimate !== null && Number(line.budget_amount || 0).toFixed(2) !== Number(row.estimate).toFixed(2)) {
        change.budget_amount = row.estimate;
        if (Number(line.forecast_final_amount || 0) === Number(line.budget_amount || 0)) change.forecast_final_amount = row.estimate;
      }
      if (budgetImport.fields.actual && row.actual !== null && Number(line.actual_cost_amount || 0).toFixed(2) !== Number(row.actual).toFixed(2)) {
        change.actual_cost_amount = row.actual;
      }
      return 'budget_amount' in change || 'actual_cost_amount' in change ? [change] : [];
    });
    if (!changes.length) {
      setBudgetImport((current) => ({ ...current, success: 'The selected matched amounts already agree with this job; nothing was changed.', error: null }));
      return;
    }
    if (changes.some((change) => 'budget_amount' in change) && !budgetImport.reason.trim()) {
      setBudgetImport((current) => ({ ...current, error: new Error('Enter a reason for changes to Original Budget.') }));
      return;
    }
    if (!window.confirm(`Import ${changes.length} changed financial line${changes.length === 1 ? '' : 's'} from ${budgetImport.file.name}? Review the selected divisions and values before continuing.`)) return;
    setBudgetImport((current) => ({ ...current, isImporting: true, error: null, success: '' }));
    let uploadedDocument = budgetImport.uploadedDocument?.file === budgetImport.file
      && budgetImport.uploadedDocument?.jobId === selectedJob.id
      ? budgetImport.uploadedDocument : null;
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      if (!uploadedDocument) {
        const documentId = crypto.randomUUID();
        const storagePath = `documents/job/${selectedJob.id}/cost-reports/${documentId}/${sanitizeDocumentFileName(budgetImport.file.name)}`;
        const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
        const { error: insertError } = await client.from('documents').insert({
          id: documentId,
          division: selectedJob.division,
          owner_type: 'job',
          owner_id: selectedJob.id,
          storage_path: storagePath,
          file_name: budgetImport.file.name,
          document_type: 'cost_reports',
          description: 'Source cost report submitted from Job Financials. Uploading the file does not by itself confirm that financial values were applied.',
          file_size_bytes: budgetImport.file.size,
          mime_type: budgetImport.file.type || null,
          created_by: createdBy,
        });
        if (insertError) throw insertError;
        const { error: uploadError } = await client.storage.from(DOCUMENT_BUCKET).upload(storagePath, budgetImport.file, {
          contentType: budgetImport.file.type || 'application/octet-stream',
          upsert: false,
        });
        if (uploadError) {
          await archiveFailedDocument(client, documentId, `Cost report upload failed: ${uploadError.message}`);
          throw uploadError;
        }
        uploadedDocument = { id: documentId, storagePath, file: budgetImport.file, jobId: selectedJob.id };
        setBudgetImport((current) => current.file === budgetImport.file ? { ...current, uploadedDocument } : current);
        jobDocuments.reload();
      }
      const documentedChanges = changes.map((change) => ({
        ...change,
        source: { ...change.source, document_id: uploadedDocument.id, storage_path: uploadedDocument.storagePath },
      }));
      const { error } = await client.rpc('save_job_financial_batch', {
        p_job_id: selectedJob.id, p_lines: documentedChanges,
        p_reason: changes.some((change) => 'budget_amount' in change) ? budgetImport.reason.trim() : null,
      });
      if (error) throw error;
      setBudgetImport((current) => ({ ...current, isImporting: false, success: `${changes.length} financial line${changes.length === 1 ? '' : 's'} updated. The source report is in Documents; revenue was not changed.`, error: null }));
      jobBudget.reload();
    } catch (error) {
      console.error('Job budget import failed', error);
      setBudgetImport((current) => ({ ...current, isImporting: false, error: uploadedDocument
        ? new Error(`${error.message} The source report remains in Documents; no financial values were changed by the failed batch. Correct the issue, then retry without re-uploading.`)
        : error, success: '' }));
    }
  }

  function nextScheduleSortOrder() {
    if (!jobSchedule.items.length) return 10;
    return Math.max(...jobSchedule.items.map((item) => Number(item.sort_order) || 0)) + 10;
  }

  function nextScheduleDisplayOrder() {
    return jobSchedule.items.length + 1;
  }

  function scheduleDisplayOrder(row) {
    const index = jobSchedule.items.findIndex((item) => item.id === row?.id);
    if (index >= 0) return index + 1;
    const rawOrder = Number(row?.sort_order);
    if (!Number.isFinite(rawOrder) || rawOrder <= 0) return nextScheduleDisplayOrder();
    return Math.max(1, Math.round(rawOrder / 10));
  }

  function startScheduleEdit(row) {
    setIsAddingScheduleItem(false);
    setScheduleForm({
      id: row.id,
      title: row.title || '',
      description: row.description || '',
      target_date: row.target_date || '',
      initial_start_date: row.initial_start_date || '',
      actual_start_date: row.actual_start_date || '',
      initial_completion_date: row.initial_completion_date || row.target_date || '',
      actual_completion_date: row.actual_completion_date || '',
      duration_days: row.duration_days === null || row.duration_days === undefined ? '' : String(row.duration_days),
      dependencies: row.dependencies || '',
      status: SCHEDULE_STATUS_OPTIONS.includes(row.status) ? row.status : 'pending',
      sort_order: String(scheduleDisplayOrder(row)),
      note: row.note || '',
      isSaving: false,
      error: null,
      success: '',
    });
  }

  function resetScheduleForm() {
    setScheduleForm(DEFAULT_SCHEDULE_FORM);
    setIsAddingScheduleItem(false);
  }

  function startScheduleAdd() {
    if (!canManageSelectedJob || isAddingScheduleItem) return;
    setScheduleForm({
      ...DEFAULT_SCHEDULE_FORM,
      sort_order: String(nextScheduleDisplayOrder()),
    });
    setIsAddingScheduleItem(true);
  }

  function handleSchedulePrint(mode) {
    setSchedulePrintMode(mode);
  }

  async function handleScheduleSave(event) {
    event?.preventDefault?.();

    if (!selectedJob || !canManageSelectedJob || scheduleForm.isSaving) return;

    if (!scheduleForm.title.trim()) {
      setScheduleForm((current) => ({ ...current, error: new Error('Enter a schedule title before saving.') }));
      return;
    }

    const createdBy = user?.fullName || user?.primaryEmailAddress?.emailAddress || user?.id || 'Unknown User';
    const displaySortOrder = parseOptionalNumber(scheduleForm.sort_order);
    const payload = {
      job_id: selectedJob.id,
      division: selectedJob.division,
      title: scheduleForm.title.trim(),
      description: scheduleForm.description.trim() || null,
      target_date: scheduleForm.target_date || scheduleForm.initial_completion_date || null,
      initial_start_date: scheduleForm.initial_start_date || null,
      actual_start_date: scheduleForm.actual_start_date || null,
      initial_completion_date: scheduleForm.initial_completion_date || scheduleForm.target_date || null,
      actual_completion_date: scheduleForm.actual_completion_date || null,
      duration_days: parseOptionalNumber(scheduleForm.duration_days),
      dependencies: scheduleForm.dependencies.trim() || null,
      status: SCHEDULE_STATUS_OPTIONS.includes(scheduleForm.status) ? scheduleForm.status : 'pending',
      sort_order: displaySortOrder == null ? nextScheduleSortOrder() : Math.max(1, Math.round(displaySortOrder)) * 10,
      note: scheduleForm.note.trim() || null,
    };

    setScheduleForm((current) => ({ ...current, isSaving: true, error: null, success: '' }));

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const existingRow = scheduleForm.id
        ? jobSchedule.items.find((item) => item.id === scheduleForm.id)
        : null;
      const query = scheduleForm.id
        ? client
          .from('job_schedule_items')
          .update(payload)
          .eq('id', scheduleForm.id)
          .eq('job_id', selectedJob.id)
          .select(JOB_SCHEDULE_SELECT_FIELDS)
          .single()
        : client
          .from('job_schedule_items')
          .insert({ ...payload, created_by: createdBy })
          .select(JOB_SCHEDULE_SELECT_FIELDS)
          .single();
      const { data, error } = await query;

      if (error) throw error;

      await writeJobChangeLog(client, {
        action: scheduleForm.id ? 'update' : 'create',
        recordId: data?.id || scheduleForm.id,
        beforeData: scheduleAuditSnapshot(existingRow),
        afterData: scheduleAuditSnapshot(data),
        note: `${payload.title} ${scheduleForm.id ? 'updated' : 'added'} in Schedule.`,
      });

      setScheduleForm({
        ...DEFAULT_SCHEDULE_FORM,
        success: `${payload.title} ${scheduleForm.id ? 'updated' : 'added'} in Schedule.`,
      });
      setIsAddingScheduleItem(false);
      jobSchedule.reload();
    } catch (error) {
      console.error('Job schedule save failed', error);
      setScheduleForm((current) => ({ ...current, isSaving: false, error, success: '' }));
    }
  }

  async function handleScheduleArchive(row, reason, confirmed = false) {
    if (!row?.id || !selectedJob?.id || !canManageSelectedJob || scheduleAction.id) return;
    if (!confirmed) {
      setJobConfirmation({ kind: 'schedule-archive', record: row, label: row.title || 'this schedule item' });
      return;
    }

    setScheduleAction({ id: row.id, action: 'archive', error: null });

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc('archive_job_schedule_item', {
        p_schedule_item_id: row.id,
        p_reason: reason?.trim() || null,
      });

      if (error) throw error;

      setScheduleAction({ id: '', action: '', error: null });
      if (scheduleForm.id === row.id) resetScheduleForm();
      jobSchedule.reload();
    } catch (error) {
      console.error('Job schedule archive failed', error);
      setScheduleAction({ id: '', action: '', error });
    }
  }

  async function handleScheduleMove(row, direction) {
    if (!row?.id || !selectedJob?.id || !canManageSelectedJob || scheduleAction.id) return;

    const currentIndex = jobSchedule.items.findIndex((item) => item.id === row.id);
    const nextIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    const neighbor = jobSchedule.items[nextIndex];
    if (currentIndex < 0 || !neighbor) return;

    setScheduleAction({ id: row.id, action: direction, error: null });

    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const reorderedItems = [...jobSchedule.items];
      [reorderedItems[currentIndex], reorderedItems[nextIndex]] = [reorderedItems[nextIndex], reorderedItems[currentIndex]];
      const results = await Promise.all(reorderedItems.map((item, index) => client
        .from('job_schedule_items')
        .update({ sort_order: (index + 1) * 10 })
        .eq('id', item.id)
        .eq('job_id', selectedJob.id)));
      const failedResult = results.find((result) => result.error);
      if (failedResult?.error) throw failedResult.error;

      const movedRow = reorderedItems.find((item) => item.id === row.id);
      await writeJobChangeLog(client, {
        action: 'update',
        recordId: row.id,
        beforeData: scheduleAuditSnapshot(row),
        afterData: scheduleAuditSnapshot({
          ...movedRow,
          sort_order: (nextIndex + 1) * 10,
        }),
        note: `${row.title || 'Schedule item'} moved ${direction}.`,
      });

      setScheduleAction({ id: '', action: '', error: null });
      jobSchedule.reload();
    } catch (error) {
      console.error('Job schedule reorder failed', error);
      setScheduleAction({ id: '', action: '', error });
      jobSchedule.reload();
    }
  }

  async function handleJobAssignment(row, reason, confirmed = false) {
    if (!selectedJob || !row?.user_id || !canManageSelectedJob || jobAssignmentAction.userId) return;
    const isAssigned = Boolean(row.assignment_id);
    if (!confirmed) {
      setJobConfirmation({ kind: 'assignment', record: row, label: row.display_name || row.email || row.user_id, isAssigned });
      return;
    }
    setJobAssignmentAction({ userId: row.user_id, error: null });
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc('set_job_user_assignment_v5', {
        p_job_id: selectedJob.id,
        p_user_id: row.user_id,
        p_is_assigned: !isAssigned,
        p_assignment_role: row.assignment_role || 'member',
        p_reason: reason?.trim() || null,
      });
      if (error) throw error;
      setJobAssignmentAction({ userId: '', error: null });
      jobAssignments.reload();
    } catch (error) {
      setJobAssignmentAction({ userId: '', error });
    }
  }

  async function handleJobAssignmentRole(row, assignmentRole, reason, confirmed = false) {
    if (!selectedJob || !row?.assignment_id || !canManageSelectedJob || jobAssignmentAction.userId) return;
    if (!confirmed) {
      setJobConfirmation({ kind: 'assignment-role', record: row, assignmentRole, label: row.display_name || row.email || row.user_id });
      return;
    }
    setJobAssignmentAction({ userId: row.user_id, error: null });
    try {
      const token = await getSupabaseAccessToken(getToken);
      const client = createSupabaseClient(token);
      const { error } = await client.rpc('set_job_user_assignment_v5', {
        p_job_id: selectedJob.id,
        p_user_id: row.user_id,
        p_is_assigned: true,
        p_assignment_role: assignmentRole,
        p_reason: reason?.trim() || null,
      });
      if (error) throw error;
      setJobAssignmentAction({ userId: '', error: null });
      jobAssignments.reload();
    } catch (error) {
      setJobAssignmentAction({ userId: '', error });
    }
  }

  function cancelJobConfirmation() {
    if (!jobConfirmation) return;
    setJobConfirmation(null);
  }

  async function confirmJobConfirmation(reason) {
    const confirmation = jobConfirmation;
    if (!confirmation) return;
    if (confirmation.kind === 'document-archive') {
      await handleDocumentArchive(confirmation.record, reason, true);
      return;
    }
    setJobConfirmation(null);

    switch (confirmation.kind) {
      case 'job-archive':
        await handleJobArchive(reason, true);
        break;
      case 'document-archive':
        await handleDocumentArchive(confirmation.record, reason, true);
        break;
      case 'buyout-archive':
        await handleBuyoutArchive(confirmation.record, reason);
        break;
      case 'buyout-award':
        await handleVendorQuoteAward(confirmation.record, reason);
        break;
      case 'budget-archive':
        await handleBudgetArchive(confirmation.record, reason);
        break;
      case 'revenue-archive':
        await handleRevenueArchive(confirmation.record, reason);
        break;
      case 'budget-delete':
      case 'revenue-delete':
        await handleEmptyFinancialDelete(confirmation.kind, confirmation.record, true);
        break;
      case 'schedule-archive':
        await handleScheduleArchive(confirmation.record, reason, true);
        break;
      case 'assignment':
        await handleJobAssignment(confirmation.record, reason, true);
        break;
      case 'assignment-role':
        await handleJobAssignmentRole(confirmation.record, confirmation.assignmentRole, reason, true);
        break;
      default:
        break;
    }
  }

  function confirmationCopy() {
    if (!jobConfirmation) return null;
    if (jobConfirmation.kind === 'assignment') {
      return {
        title: `${jobConfirmation.isAssigned ? 'Remove' : 'Assign'} job team member`,
        description: `${jobConfirmation.isAssigned ? 'Remove' : 'Assign'} ${jobConfirmation.label} ${jobConfirmation.isAssigned ? 'from' : 'to'} ${jobLabel(selectedJob)}.`,
        confirmLabel: jobConfirmation.isAssigned ? 'Remove from job' : 'Assign to job',
        tone: jobConfirmation.isAssigned ? 'danger' : 'default',
      };
    }
    if (jobConfirmation.kind === 'assignment-role') {
      const roleLabel = formatStatus(jobConfirmation.assignmentRole);
      return {
        title: `Change assignment role to ${roleLabel}`,
        description: `${jobConfirmation.label} will be assigned as ${roleLabel} on ${jobLabel(selectedJob)}. Project Manager authority can affect financial approval scope.`,
        confirmLabel: 'Change assignment role',
        tone: 'default',
      };
    }
    if (jobConfirmation.kind === 'buyout-award') {
      return {
        title: `Award ${jobConfirmation.label}`,
        description: `Award this vendor quote and set its buyout item to Ordered. The vendor amount and lead times will become the item's awarded values.`,
        confirmLabel: 'Award quote',
        tone: 'default',
      };
    }
    if (['budget-delete', 'revenue-delete'].includes(jobConfirmation.kind)) {
      return {
        title: `Delete ${jobConfirmation.label}`,
        description: 'Permanently remove this unused line. The server will allow deletion only when every financial value is zero and no Change Order, Pay App, or billing history references it.',
        confirmLabel: 'Delete unused line',
        tone: 'danger',
      };
    }
    return {
      title: `Archive ${jobConfirmation.label}`,
      description: `Archive ${jobConfirmation.label} from this job. Archived records stay in the audit history and can be reviewed later.`,
      confirmLabel: 'Archive record',
      tone: 'danger',
    };
  }

  function renderActiveTab() {
    if (activeTab === 'permits') return <JobPermitRegister job={selectedJob} permissions={permissions} onPanelState={setPermitPanelState} />;
    if (activeTab === 'assignments') {
      const columns = [
        { key: 'display_name', header: 'User', render: (row) => <strong>{row.display_name || row.email || row.user_id}</strong> },
        { key: 'email', header: 'Email', fallback: '-' },
        { key: 'business_role', header: 'Business role', fallback: 'User' },
        { key: 'division', header: 'Department', fallback: '-' },
        { key: 'assignment_role', header: 'Project role', render: (row) => row.assignment_id && canManageSelectedJob ? <select aria-label={`Project role for ${row.display_name || row.email || row.user_id}`} value={row.assignment_role || 'member'} onChange={(event) => handleJobAssignmentRole(row, event.target.value)} disabled={jobAssignmentAction.userId === row.user_id}><option value="member">Member</option><option value="lead">Lead</option><option value="superintendent">Superintendent</option><option value="project_manager" disabled={!['Manager', 'Director'].includes(row.business_role)}>Project Manager</option></select> : row.assignment_id ? formatStatus(row.assignment_role || 'member') : '-' },
        { key: 'assigned_at', header: 'Assigned', render: (row) => row.assigned_at ? formatDateTime(row.assigned_at) : '-' },
        { key: 'actions', header: 'Actions', render: (row) => canManageSelectedJob ? <button type="button" className={row.assignment_id ? 'secondary-button secondary-button--danger' : 'secondary-button'} onClick={() => handleJobAssignment(row)} disabled={jobAssignmentAction.userId === row.user_id}>{jobAssignmentAction.userId === row.user_id ? 'Saving...' : row.assignment_id ? 'Remove' : 'Assign'}</button> : 'Read only' },
      ];
      return (
        <>
          <Toolbar eyebrow="Assignments" title="Job team" description="Assign people to this job. Assigned users see it in their Dashboard." actions={<button type="button" className="secondary-button" onClick={jobAssignments.reload} disabled={jobAssignments.isLoading}>Refresh</button>} />
          <DataTable columns={columns} rows={jobAssignments.rows} getRowKey={(row) => row.user_id} permissions={permissions} isLoading={jobAssignments.isLoading} error={jobAssignments.error || jobAssignmentAction.error} dense minWidth="760px" emptyTitle="No users are available" emptyDescription="Users within your approved scope will appear here." />
        </>
      );
    }
    if (activeTab === 'details') {
      return (
        <div className="job-detail-facts">
          <AttachedEstimates jobId={selectedJob.id} permissions={permissions}/>
          <div className="profile-field-grid job-detail-facts__metadata">
            {renderFact('Job number', selectedJob.job_number || 'Not assigned')}
            {renderFact('Name', selectedJob.name)}
            {renderFact('Type', formatJobType(selectedJob.job_type))}
            {renderFact('Status', formatStatus(selectedJob.status))}
            {renderFact('Division', selectedJob.division)}
            {renderFact('Service call #', selectedJob.service_call_number || 'Not applicable')}
            {renderFact('Created', formatDateTime(selectedJob.created_at))}
            {renderFact('Updated', formatDateTime(selectedJob.updated_at))}
            {renderFact('Created by', selectedJob.created_by || 'Not recorded')}
          </div>
          <div className="job-detail-facts__narrative">
            {renderFact('Address', buildAddress(selectedJob), 'job-detail-facts__address')}
            {renderFact('Description', selectedJob.description || 'No description recorded', 'job-detail-facts__description')}
            {renderFact('Notes', selectedJob.notes || 'No notes recorded', 'job-detail-facts__notes')}
          </div>
        </div>
      );
    }

    if (activeTab === 'documents') {
      const uploadedCategoryKeys = new Set(jobDocuments.documents.map((document) => document.document_type).filter(Boolean));
      const checklistRows = JOB_DOCUMENT_CATEGORIES.filter(category=>!category.optional).map((category) => ({
        ...category,
        status: uploadedCategoryKeys.has(category.key) ? 'uploaded' : 'missing',
      }));
      const filteredDocuments=filterDocuments(jobDocuments.documents,{section:documentSectionFilter,tag:documentTagFilter,type:documentCategoryFilter});
      const documentColumns = [
        ...JOB_DOCUMENT_COLUMNS,
        {key:'organization',header:'Tags',render:documentTagsLabel},
        {
          key: 'actions',
          header: 'Actions',
          render: (row) => {
            const isBusy = documentAction.id === row.id;
            return (
              <div className="job-document-actions">
                <DocumentFileActions document={row}/>
                {canManageSelectedJob&&<DocumentSectionControl document={row} onChanged={()=>{jobDocuments.reload();jobHistory.reload();}}/>}
                {canManageSelectedJob && !['service_inspections','afc_calculations','afc_labels'].includes(row.document_type) ? (
                  <DocumentEditControl key={row.id} document={row} ownerType="job" ownerId={selectedJob.id} disabled={isBusy} onChanged={() => { jobDocuments.reload(); jobHistory.reload(); }} />
                ) : null}
                {canManageSelectedJob && !['service_inspections','afc_calculations','afc_labels'].includes(row.document_type) ? (
                  <button type="button" className="secondary-button secondary-button--danger" onClick={() => handleDocumentArchive(row)} disabled={isBusy}>
                    {isBusy && documentAction.action === 'archive' ? 'Archiving...' : 'Archive'}
                  </button>
                ) : null}
              </div>
            );
          },
        },
      ];

      return (
        <>
          <DocumentSections documents={jobDocuments.documents} value={documentSectionFilter} onChange={setDocumentSectionFilter}/>
          <DocumentTagFilter documents={jobDocuments.documents} value={documentTagFilter} onChange={setDocumentTagFilter}/>
          {permissions.canAccessAddon?.('available_fault_current')&&<button className="secondary-button" onClick={()=>navigate('/afc',{state:{jobId:selectedJob.id}})}>Open linked AFC studies</button>}
          <section className="job-document-checklist" aria-label="Job document checklist">
            {checklistRows.map((category) => (
              <button
                key={category.key}
                type="button"
                className={`job-document-checklist__item ${category.status === 'uploaded' ? 'is-uploaded' : 'is-missing'}${documentCategoryFilter === category.key ? ' is-selected' : ''}`}
                onClick={() => setDocumentCategoryFilter((current) => current === category.key ? '' : category.key)}
                aria-pressed={documentCategoryFilter === category.key}
              >
                <div>
                  <strong>{category.label}</strong>
                  <p>{category.description}</p>
                </div>
                <StatusBadge tone={category.status === 'uploaded' ? 'good' : 'neutral'}>
                  {category.status === 'uploaded' ? 'Uploaded' : 'Missing'}
                </StatusBadge>
              </button>
            ))}
          </section>

          {documentCategoryFilter ? (
            <Toolbar
              eyebrow="Filtered documents"
              title={documentCategoryLabel(documentCategoryFilter)}
              description="Showing documents in the selected category."
              actions={<button type="button" className="secondary-button" onClick={() => setDocumentCategoryFilter('')}>Show all</button>}
            />
          ) : null}

          <DataTable
            columns={documentColumns}
            rows={filteredDocuments}
            getRowKey={(row) => row.id}
            permissions={permissions}
            isLoading={jobDocuments.isLoading}
            error={jobDocuments.error}
            dense
            minWidth="860px"
            emptyTitle={documentCategoryFilter ? `No ${documentCategoryLabel(documentCategoryFilter)} documents` : 'No documents uploaded for this job'}
            emptyDescription={documentCategoryFilter ? 'Choose another category or clear the filter to see all job documents.' : 'Upload the first document for this job.'}
          />
          {canManageSelectedJob ? <ArchivedDocuments key={selectedJob.id} ownerType="job" ownerId={selectedJob.id} refreshKey={jobDocuments.documents} onChanged={() => { jobDocuments.reload(); jobHistory.reload(); }} /> : null}
          {documentAction.error ? (
            <StatePanel
              tone="danger"
              eyebrow="Document Action Failed"
              title="Could not complete this document action"
              description={documentAction.error.message || 'Unexpected document action error.'}
              compact
            />
          ) : null}

          {canManageSelectedJob ? (
            <form className="job-document-upload" onSubmit={handleDocumentUpload}>
              <Toolbar
                eyebrow="Upload"
                title="Add job document"
                description="Choose a category and upload a file."
              />
              <div className="job-document-upload__grid">
                <label><span>Document section</span><select aria-label="Upload document section" value={uploadState.section} disabled={uploadState.isUploading} onChange={e=>setUploadState(s=>({...s,section:e.target.value}))}><option value="">Unclassified</option><option value="construction">Construction Documents</option><option value="electrical">Electrical Documents</option><option value="general">General Documents</option></select></label>
                <label>
                  <span>Category</span>
                  <select
                    value={uploadState.category}
                    onChange={(event) => setUploadState((current) => ({ ...current, category: event.target.value, error: null, success: '' }))}
                    disabled={uploadState.isUploading}
                  >
                    {JOB_DOCUMENT_CATEGORIES.filter(category=>!category.optional).map((category) => (
                      <option key={category.key} value={category.key}>{category.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>File</span>
                  <input
                    key={`${selectedJob.id}-${uploadState.success || 'ready'}`}
                    type="file"
                    onChange={(event) => setUploadState((current) => ({ ...current, file: event.target.files?.[0] ?? null, error: null, success: '' }))}
                    disabled={uploadState.isUploading}
                  />
                </label>
                <label className="job-document-upload__description">
                  <span>Description</span>
                  <input
                    type="text"
                    value={uploadState.description}
                    onChange={(event) => setUploadState((current) => ({ ...current, description: event.target.value, error: null, success: '' }))}
                    placeholder="Optional note"
                    disabled={uploadState.isUploading}
                  />
                </label>
              </div>
              {uploadState.error ? (
                <StatePanel
                  tone="danger"
                  eyebrow="Upload Failed"
                  title="Document was not uploaded"
                  description={uploadState.error.message || 'Unexpected upload error.'}
                  compact
                />
              ) : null}
              {uploadState.success ? (
                <StatePanel
                  tone="success"
                  eyebrow="Uploaded"
                  title="Document saved"
                  description={uploadState.success}
                  compact
                />
              ) : null}
              <div className="job-document-upload__actions">
                <button type="submit" className="primary-button" disabled={uploadState.isUploading || !uploadState.file}>
                  <Plus aria-hidden="true" /> {uploadState.isUploading ? 'Uploading...' : 'Upload Document'}
                </button>
              </div>
            </form>
          ) : (
            <StatePanel
              tone="neutral"
              eyebrow="Read Only"
              title="Document uploads require job management permission"
              description="You can view documents for this job, but cannot upload or edit them."
              compact
            />
          )}
        </>
      );
    }

    if (activeTab === 'buyout') {
      const selectedBuyoutLine = jobBuyout.lines.find((line) => line.id === vendorQuoteForm.buyout_line_id) || null;
      const vendorQuotesForSelectedLine = jobBuyoutVendorQuotes.rows.filter((row) => row.buyout_line_id === vendorQuoteForm.buyout_line_id);
      const quoteDocuments = jobDocuments.documents.filter((document) => document.document_type === 'quotes' && !document.archived_at);
      if (buyoutWorkspaceMode) {
        return canManageSelectedJob ? (
          <form className="job-buyout-form" onSubmit={handleBuyoutSave}>
            <Toolbar
              eyebrow={buyoutWorkspaceMode === 'edit' ? 'Edit Buyout' : 'New Buyout'}
              title={buyoutWorkspaceMode === 'edit' ? 'Edit buyout item' : 'Add buyout item'}
              description="Enter the purchase item, budget, values, lead time, and notes. Vendor quotes can be added after the item is saved."
              actions={<button type="button" className="secondary-button" onClick={returnToBuyoutList} disabled={buyoutForm.isSaving}>Back to Buyout</button>}
            />
            <div className="job-buyout-form__grid">
              <label className="job-buyout-form__wide"><span>Item</span><input type="text" value={buyoutForm.item_description} onChange={(event) => setBuyoutForm((current) => ({ ...current, item_description: event.target.value, error: null, success: '' }))} placeholder="Switchgear, lighting package, specialty gear..." disabled={buyoutForm.isSaving} /></label>
              <label><span>Quantity</span><input type="number" min="0.01" step="0.01" value={buyoutForm.quantity_needed} onChange={(event) => setBuyoutForm((current) => ({ ...current, quantity_needed: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} /></label>
              <label><span>Status</span><select value={buyoutForm.status} onChange={(event) => setBuyoutForm((current) => ({ ...current, status: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving}>{BUYOUT_STATUS_OPTIONS.map((status) => <option key={status} value={status}>{formatBuyoutStatus(status)}</option>)}</select></label>
              <label><span>Vendor / source</span><input type="text" value={buyoutForm.vendor_note} onChange={(event) => setBuyoutForm((current) => ({ ...current, vendor_note: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} /></label>
              <label><span>Budget</span><input type="number" min="0" step="0.01" value={buyoutForm.budget_amount} onChange={(event) => setBuyoutForm((current) => ({ ...current, budget_amount: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} /></label>
              <label><span>Initial value</span><input type="number" min="0" step="0.01" value={buyoutForm.initial_value} onChange={(event) => setBuyoutForm((current) => ({ ...current, initial_value: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} /></label>
              <label><span>Actual value</span><input type="number" min="0" step="0.01" value={buyoutForm.actual_value} onChange={(event) => setBuyoutForm((current) => ({ ...current, actual_value: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} /></label>
              <label><span>Initial lead</span><input type="number" min="0" step="1" value={buyoutForm.initial_lead_time_days} onChange={(event) => setBuyoutForm((current) => ({ ...current, initial_lead_time_days: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} /></label>
              <label><span>Actual lead</span><input type="number" min="0" step="1" value={buyoutForm.actual_lead_time_days} onChange={(event) => setBuyoutForm((current) => ({ ...current, actual_lead_time_days: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} /></label>
              <label className="job-buyout-form__wide"><span>Notes</span><input type="text" value={buyoutForm.note} onChange={(event) => setBuyoutForm((current) => ({ ...current, note: event.target.value, error: null, success: '' }))} placeholder="Optional checklist note" disabled={buyoutForm.isSaving} /></label>
            </div>
            {buyoutForm.error ? <StatePanel tone="danger" eyebrow="Buyout Save Failed" title="Item was not saved" description={buyoutForm.error.message || 'Unexpected buyout error.'} compact /> : null}
            <div className="job-buyout-form__actions"><button type="submit" className="primary-button" disabled={buyoutForm.isSaving || !buyoutForm.item_description.trim()}><Plus aria-hidden="true" /> {buyoutForm.isSaving ? 'Saving...' : buyoutWorkspaceMode === 'edit' ? 'Save Buyout Item' : 'Add Buyout Item'}</button></div>
          </form>
        ) : <StatePanel tone="warning" eyebrow="Read Only" title="Buyout writes require selected-job management permission" description="You can view buyout items for this job, but cannot change them." compact />;
      }
      const buyoutColumns = [
        ...JOB_BUYOUT_COLUMNS,
        {
          key: 'actions',
          header: 'Actions',
          render: (row) => {
            if (!canManageSelectedJob) return 'Read only';
            const isBusy = buyoutAction.id === row.id;
            return (
              <div className="job-buyout-actions">
                <details className="job-buyout-action-menu">
                  <summary>Edit</summary>
                  <div className="job-buyout-action-menu__content">
                    <button type="button" className="secondary-button" onClick={() => startBuyoutEdit(row)} disabled={isBusy || buyoutForm.isSaving}>Edit item</button>
                    <button type="button" className="secondary-button secondary-button--danger" onClick={() => handleBuyoutArchive(row)} disabled={isBusy || buyoutForm.isSaving}>
                      {isBusy && buyoutAction.action === 'archive' ? 'Archiving...' : 'Archive item'}
                    </button>
                  </div>
                </details>
                <details className="job-buyout-action-menu">
                  <summary>Attachments</summary>
                  <div className="job-buyout-action-menu__content">
                    <button type="button" className="secondary-button" onClick={() => startBuyoutQuoteUpload(row)} disabled={isBusy || buyoutQuoteUpload.isUploading}>Attach quote</button>
                  </div>
                </details>
                <details className="job-buyout-action-menu">
                  <summary>Vendors ({jobBuyoutVendorQuotes.rows.filter((quote) => quote.buyout_line_id === row.id).length})</summary>
                  <div className="job-buyout-action-menu__content">
                    <button type="button" className="secondary-button" onClick={() => startVendorQuoteAdd(row)} disabled={isBusy || vendorQuoteForm.isSaving}>Manage vendors</button>
                  </div>
                </details>
                <details className="job-buyout-action-menu">
                  <summary>Status: {formatBuyoutStatus(row.status)}</summary>
                  <div className="job-buyout-action-menu__content">
                    {BUYOUT_STATUS_OPTIONS.map((status) => (
                      <button
                        key={status}
                        type="button"
                        className={row.status === status ? 'primary-button' : 'secondary-button'}
                        onClick={() => handleBuyoutStatus(row, status)}
                        disabled={isBusy || row.status === status}
                      >
                        {isBusy && buyoutAction.action === status ? 'Saving...' : formatBuyoutStatus(status)}
                      </button>
                    ))}
                  </div>
                </details>
              </div>
            );
          },
        },
      ];

      return (
        <>
          <DataTable
            columns={buyoutColumns}
            rows={jobBuyout.lines}
            getRowKey={(row) => row.id}
            permissions={permissions}
            isLoading={jobBuyout.isLoading}
            error={jobBuyout.error}
            dense
            minWidth="1180px"
            emptyTitle="No buyout items for this job"
            emptyDescription="Add buyout items to track budget, value, lead time, and checklist status."
          />
          {buyoutAction.error ? (
            <StatePanel
              tone="danger"
              eyebrow="Buyout Update Failed"
              title="Could not update this buyout item"
              description={buyoutAction.error.message || 'Unexpected buyout update error.'}
              compact
            />
          ) : null}

          {buyoutQuoteUpload.buyoutLine ? (
            <form className="job-buyout-form" onSubmit={handleBuyoutQuoteUpload}>
              <Toolbar
                eyebrow="Quote"
                title={`Attach quote — ${buyoutQuoteUpload.buyoutLine.item_description || 'Buyout item'}`}
                description="The quote will be saved in this job's Documents tab."
                actions={(
                  <button type="button" className="secondary-button" onClick={cancelBuyoutQuoteUpload} disabled={buyoutQuoteUpload.isUploading}>
                    Cancel
                  </button>
                )}
              />
              <div className="job-buyout-form__grid">
                <label className="job-buyout-form__wide">
                  <span>Quote file</span>
                  <input
                    type="file"
                    onChange={(event) => setBuyoutQuoteUpload((current) => ({ ...current, file: event.target.files?.[0] ?? null, error: null, success: '' }))}
                    disabled={buyoutQuoteUpload.isUploading}
                  />
                </label>
                <label className="job-buyout-form__wide">
                  <span>Note</span>
                  <input
                    type="text"
                    value={buyoutQuoteUpload.note}
                    onChange={(event) => setBuyoutQuoteUpload((current) => ({ ...current, note: event.target.value, error: null, success: '' }))}
                    placeholder="Optional vendor or pricing note"
                    disabled={buyoutQuoteUpload.isUploading}
                  />
                </label>
              </div>
              {buyoutQuoteUpload.error ? (
                <StatePanel tone="danger" eyebrow="Quote Upload Failed" title="Quote was not uploaded" description={buyoutQuoteUpload.error.message || 'Unexpected quote upload error.'} compact />
              ) : null}
              <div className="job-buyout-form__actions">
                <button type="submit" className="primary-button" disabled={buyoutQuoteUpload.isUploading || !buyoutQuoteUpload.file}>
                  <Plus aria-hidden="true" /> {buyoutQuoteUpload.isUploading ? 'Uploading...' : 'Upload Quote'}
                </button>
              </div>
            </form>
          ) : null}
          {buyoutQuoteUpload.success ? (
            <StatePanel tone="success" eyebrow="Quote Added" title="Quote saved to Documents" description={buyoutQuoteUpload.success} compact />
          ) : null}

          {vendorQuoteForm.buyout_line_id ? (
            <form className="job-buyout-form" onSubmit={handleVendorQuoteSave}>
              <Toolbar
                eyebrow={vendorQuoteForm.id ? 'Edit Vendor Quote' : 'Vendor Quote'}
                title={`${vendorQuoteForm.id ? 'Edit quote' : 'Add vendor quote'} — ${selectedBuyoutLine?.item_description || 'Buyout item'}`}
                description="Record each vendor response, quote amount, and lead time. Use the attached quote file from Documents when available."
                actions={(
                  <button type="button" className="secondary-button" onClick={resetVendorQuoteForm} disabled={vendorQuoteForm.isSaving}>
                    Close
                  </button>
                )}
              />
              <div className="job-buyout-form__grid">
                <label>
                  <span>Vendor</span>
                  <input type="text" value={vendorQuoteForm.vendor_name} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, vendor_name: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving} />
                </label>
                <label>
                  <span>Contact</span>
                  <input type="text" value={vendorQuoteForm.contact_name} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, contact_name: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving} />
                </label>
                <label>
                  <span>Contact email</span>
                  <input type="email" value={vendorQuoteForm.contact_email} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, contact_email: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving} />
                </label>
                <label>
                  <span>Request status</span>
                  <select value={vendorQuoteForm.request_status} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, request_status: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving}>
                    {VENDOR_QUOTE_STATUS_OPTIONS.map((status) => <option key={status} value={status}>{formatBuyoutStatus(status)}</option>)}
                  </select>
                </label>
                <label>
                  <span>Quote number</span>
                  <input type="text" value={vendorQuoteForm.quote_number} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, quote_number: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving} />
                </label>
                <label>
                  <span>Quoted amount</span>
                  <input type="number" min="0" step="0.01" value={vendorQuoteForm.quoted_amount} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, quoted_amount: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving} />
                </label>
                <label>
                  <span>Initial lead (days)</span>
                  <input type="number" min="0" step="1" value={vendorQuoteForm.original_lead_time_days} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, original_lead_time_days: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving} />
                </label>
                <label>
                  <span>Current lead (days)</span>
                  <input type="number" min="0" step="1" value={vendorQuoteForm.current_lead_time_days} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, current_lead_time_days: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving} />
                </label>
                <label>
                  <span>Quote valid through</span>
                  <input type="date" value={vendorQuoteForm.valid_until} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, valid_until: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving} />
                </label>
                <label>
                  <span>Attached quote</span>
                  <select value={vendorQuoteForm.document_id} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, document_id: event.target.value, error: null, success: '' }))} disabled={vendorQuoteForm.isSaving}>
                    <option value="">No file linked</option>
                    {quoteDocuments.map((document) => <option key={document.id} value={document.id}>{document.file_name}</option>)}
                  </select>
                </label>
                <label className="job-buyout-form__wide">
                  <span>Notes</span>
                  <input type="text" value={vendorQuoteForm.note} onChange={(event) => setVendorQuoteForm((current) => ({ ...current, note: event.target.value, error: null, success: '' }))} placeholder="Clarifications, exclusions, or follow-up notes" disabled={vendorQuoteForm.isSaving} />
                </label>
              </div>
              {vendorQuoteForm.error ? <StatePanel tone="danger" eyebrow="Vendor Quote Failed" title="Quote was not saved" description={vendorQuoteForm.error.message || 'Unexpected vendor quote error.'} compact /> : null}
              {vendorQuoteForm.success ? <StatePanel tone="success" eyebrow="Saved" title="Vendor quote updated" description={vendorQuoteForm.success} compact /> : null}
              <div className="job-buyout-form__actions">
                {vendorQuoteForm.contact_email ? <a className="secondary-button" href={`mailto:${vendorQuoteForm.contact_email}?subject=${encodeURIComponent(`Quote request — ${selectedBuyoutLine?.item_description || 'Buyout item'}`)}`}>Open Email</a> : null}
                <button type="submit" className="primary-button" disabled={vendorQuoteForm.isSaving || !vendorQuoteForm.vendor_name.trim()}>
                  <Plus aria-hidden="true" /> {vendorQuoteForm.isSaving ? 'Saving...' : vendorQuoteForm.id ? 'Save Vendor Quote' : 'Add Vendor Quote'}
                </button>
              </div>
              {vendorQuotesForSelectedLine.length ? (
                <DataTable
                  columns={[
                    { key: 'vendor_name', header: 'Vendor' },
                    { key: 'request_status', header: 'Status', render: (row) => <StatusBadge status={row.request_status}>{formatBuyoutStatus(row.request_status)}</StatusBadge> },
                    { key: 'quoted_amount', header: 'Quote', render: (row) => formatMoney(row.quoted_amount) },
                    { key: 'original_lead_time_days', header: 'Initial Lead', render: (row) => row.original_lead_time_days == null ? '—' : `${row.original_lead_time_days} days` },
                    { key: 'current_lead_time_days', header: 'Current Lead', render: (row) => row.current_lead_time_days == null ? '—' : `${row.current_lead_time_days} days` },
                    { key: 'actions', header: 'Actions', render: (row) => (
                      <div className="job-buyout-actions">
                        <button type="button" className="secondary-button" onClick={() => startVendorQuoteEdit(row)} disabled={vendorQuoteForm.isSaving}>Edit</button>
                        {row.awarded_at ? <StatusBadge status="ordered">Awarded</StatusBadge> : <button type="button" className="primary-button" onClick={() => handleVendorQuoteAward(row)} disabled={vendorQuoteForm.isSaving || row.request_status !== 'quoted'}>Award</button>}
                      </div>
                    ) },
                  ]}
                  rows={vendorQuotesForSelectedLine}
                  getRowKey={(row) => row.id}
                  permissions={permissions}
                  isLoading={jobBuyoutVendorQuotes.isLoading}
                  error={jobBuyoutVendorQuotes.error}
                  dense
                  minWidth="920px"
                />
              ) : null}
            </form>
          ) : null}

          {canManageSelectedJob && buyoutWorkspaceMode ? (
            <form className="job-buyout-form" onSubmit={handleBuyoutSave}>
              <Toolbar
                eyebrow={buyoutForm.id ? 'Edit' : 'Add'}
                title={buyoutForm.id ? 'Edit buyout item' : 'Add buyout item'}
                description="Track quantities, values, lead times, and status."
                actions={buyoutForm.id ? (
                  <button type="button" className="secondary-button" onClick={resetBuyoutForm} disabled={buyoutForm.isSaving}>
                    Cancel Edit
                  </button>
                ) : null}
              />
              <div className="job-buyout-form__grid">
                <label className="job-buyout-form__wide">
                  <span>Item</span>
                  <input
                    type="text"
                    value={buyoutForm.item_description}
                    onChange={(event) => setBuyoutForm((current) => ({ ...current, item_description: event.target.value, error: null, success: '' }))}
                    placeholder="Switchgear, lighting package, specialty gear..."
                    disabled={buyoutForm.isSaving}
                  />
                </label>
                <label>
                  <span>Quantity</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={buyoutForm.quantity_needed}
                    onChange={(event) => setBuyoutForm((current) => ({ ...current, quantity_needed: event.target.value, error: null, success: '' }))}
                    disabled={buyoutForm.isSaving}
                  />
                </label>
                <label>
                  <span>Status</span>
                  <select
                    value={buyoutForm.status}
                    onChange={(event) => setBuyoutForm((current) => ({ ...current, status: event.target.value, error: null, success: '' }))}
                    disabled={buyoutForm.isSaving}
                  >
                    {BUYOUT_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>{formatBuyoutStatus(status)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Vendor / source</span>
                  <input
                    type="text"
                    value={buyoutForm.vendor_note}
                    onChange={(event) => setBuyoutForm((current) => ({ ...current, vendor_note: event.target.value, error: null, success: '' }))}
                    disabled={buyoutForm.isSaving}
                  />
                </label>
                <label>
                  <span>Budget</span>
                  <input type="number" min="0" step="0.01" value={buyoutForm.budget_amount} onChange={(event) => setBuyoutForm((current) => ({ ...current, budget_amount: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} />
                </label>
                <label>
                  <span>Initial value</span>
                  <input type="number" min="0" step="0.01" value={buyoutForm.initial_value} onChange={(event) => setBuyoutForm((current) => ({ ...current, initial_value: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} />
                </label>
                <label>
                  <span>Actual value</span>
                  <input type="number" min="0" step="0.01" value={buyoutForm.actual_value} onChange={(event) => setBuyoutForm((current) => ({ ...current, actual_value: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} />
                </label>
                <label>
                  <span>Initial lead</span>
                  <input type="number" min="0" step="1" value={buyoutForm.initial_lead_time_days} onChange={(event) => setBuyoutForm((current) => ({ ...current, initial_lead_time_days: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} />
                </label>
                <label>
                  <span>Actual lead</span>
                  <input type="number" min="0" step="1" value={buyoutForm.actual_lead_time_days} onChange={(event) => setBuyoutForm((current) => ({ ...current, actual_lead_time_days: event.target.value, error: null, success: '' }))} disabled={buyoutForm.isSaving} />
                </label>
                <label className="job-buyout-form__wide">
                  <span>Notes</span>
                  <input
                    type="text"
                    value={buyoutForm.note}
                    onChange={(event) => setBuyoutForm((current) => ({ ...current, note: event.target.value, error: null, success: '' }))}
                    placeholder="Optional checklist note"
                    disabled={buyoutForm.isSaving}
                  />
                </label>
              </div>
              {buyoutForm.error ? (
                <StatePanel tone="danger" eyebrow="Buyout Save Failed" title="Item was not saved" description={buyoutForm.error.message || 'Unexpected buyout error.'} compact />
              ) : null}
              {buyoutForm.success ? (
                <StatePanel tone="success" eyebrow="Saved" title="Buyout item saved" description={buyoutForm.success} compact />
              ) : null}
              <div className="job-buyout-form__actions">
                <button type="submit" className="primary-button" disabled={buyoutForm.isSaving || !buyoutForm.item_description.trim()}>
                  <Plus aria-hidden="true" /> {buyoutForm.isSaving ? 'Saving...' : buyoutForm.id ? 'Save Buyout Item' : 'Add Buyout Item'}
                </button>
              </div>
            </form>
          ) : (
            <StatePanel
              tone="neutral"
              eyebrow="Read Only"
              title="Buyout writes require selected-job management permission"
              description="You can view buyout items for this job, but cannot change them."
              compact
            />
          )}
        </>
      );
    }

    if (activeTab === 'transactions') {
      return (
        <>
          <DataTable
            columns={JOB_TRANSACTION_COLUMNS}
            rows={jobTransactions.rows}
            getRowKey={(row) => row.transaction_item_id}
            permissions={permissions}
            isLoading={jobTransactions.isLoading}
            error={jobTransactions.error}
            dense
            minWidth="1120px"
            emptyTitle="No material transactions for this job"
            emptyDescription="Material issued to this job will appear here."
          />
        </>
      );
    }

    if (activeTab === 'change_orders') {
      const approvedOnly = approvedAdjustmentJob === selectedJob.id;
      const approvedSelection = approvedOnly && jobChangeOrders.matchesJob ? approvedContractChanges(jobChangeOrders.rows) : null;
      const changeOrderColumns = [
        { key: 'co_number', header: 'Number', sortable: true, render: (row) => <strong>{row.co_number}</strong> },
        { key: 'record_type', header: 'Type', render: (row) => row.record_type === 'credit' ? 'Credit' : 'Change Order' },
        { key: 'title', header: 'Title', sortable: true, render: (row) => row.title },
        { key: 'status', header: 'Status', sortable: true, render: (row) => <StatusBadge status={row.status} /> },
        { key: 'price_amount', header: 'Total', sortable: true, align: 'right', render: (row) => row.price_amount == null ? 'Not priced' : formatMoney(row.price_amount) },
        { key: 'decision_at', header: 'Decision', sortable: true, render: (row) => row.approved_at ? `Approved ${formatDateTime(row.approved_at)}` : row.denied_at ? `Denied ${formatDateTime(row.denied_at)}` : '-' },
        { key: 'actions', header: 'Actions', render: (row) => <div className="guided-co__actions"><button type="button" className="secondary-button" onClick={() => setChangeOrderWorkspaceOrder(row)}>{row.status === 'draft' && permissions?.canCreateChangeOrders ? 'Edit Draft' : row.status === 'submitted' && permissions?.canSubmitChangeOrders ? 'Review / Edit' : row.status === 'approved' && permissions?.canReviseChangeOrders ? 'Review / Revise / Void' : row.status === 'voided' ? 'View Voided' : row.status === 'denied' ? 'View Denied' : 'View'}</button>{row.status === 'draft' && row.guided_state?.workflow === 'change_order' && permissions?.canCreateChangeOrders ? <button type="button" className="secondary-button" onClick={() => setGuidedChangeOrder(row)}>Resume with Silas</button> : null}</div> },
      ];
      return (
        <>
          {permissions?.canCreateChangeOrders ? (
            <div className="job-financials-quick-actions">
            <button type="button" className="primary-button" onClick={() => setChangeOrderWorkspaceOrder(null)} {...uiElementAttributes('FUNCTION', 'Add Change Order')}><Plus aria-hidden="true" /> New Change Order / Credit</button>
            <button type="button" className="secondary-button" onClick={() => setGuidedChangeOrder(null)}>Help Me Build It</button>
            </div>
          ) : null}
          {approvedOnly && <div className="job-financials-quick-actions">
            <button type="button" className="secondary-button" onClick={() => setApprovedAdjustmentJob(null)}>Show all changes</button>
            <span>Showing current approved changes and credits</span>
          </div>}
          <DataTable
            columns={changeOrderColumns}
            rows={approvedOnly ? sortedChangeOrders.filter(row => approvedSelection?.ids.has(row.id)) : filterAdjustments(sortedChangeOrders, adjustmentView)}
            getRowKey={(row) => row.id}
            permissions={permissions}
            isLoading={jobChangeOrders.isLoading || (approvedOnly && !jobChangeOrders.matchesJob)}
            error={jobChangeOrders.error || (approvedOnly && jobChangeOrders.matchesJob && !approvedSelection ? new Error('Approval totals require a review of the change-order revision history.') : null)}
            sortKey={changeOrderSort.key}
            sortDirection={changeOrderSort.direction}
            onSort={sortChangeOrders}
            dense
            minWidth="900px"
            emptyTitle="No change orders for this job"
            emptyDescription="Save a draft at any point. Approval commits its financial changes."
          />
          <ContractAdjustmentTools job={selectedJob} rows={sortedChangeOrders} view={adjustmentView} onViewChange={setAdjustmentView} />
        </>
      );
    }

    if (activeTab === 'financials' && showForecast && !showFinancialsWorkspace) {
      return <JobForecastPanel key={selectedJob.id}
        lines={jobBudget.lines} isLoading={jobBudget.isLoading} loadError={jobBudget.error}
        onClose={() => setForecastJobId(null)} onSave={(patches) => saveJobForecast(selectedJob.id, patches)} />;
    }

    if (['financials', 'billing'].includes(activeTab)) {
      const approvedChangeOrderCostByBudgetLineId = jobChangeOrderPostings.rows.reduce((map, posting) => {
        if (!posting.job_budget_line_id) return map;
        map.set(posting.job_budget_line_id, (map.get(posting.job_budget_line_id) || 0) + Number(posting.amount_delta || 0));
        return map;
      }, new Map());
      const approvedChangeOrderCostByProjectDivisionId = new Map();
      const budgetLineChangeOrderAmount = (row) => approvedChangeOrderCostByBudgetLineId.get(row.id) || 0;
      const budgetLineRevisedBudget = (row) => effectiveCurrentBudget(row, budgetLineChangeOrderAmount(row));
      if (activeTab === 'financials' && financialsVersionEnabled && !showLegacyFinancials && !isEditingDivisionNames && !showFinancialsWorkspace &&
          !budgetForm.id && !isAddingBudgetLine && !isBudgetBulkInputOpen && !isBudgetImportOpen && !isBudgetTemplateOpen) {
        const sources = [jobBudget, jobRevenue, jobChangeOrders, jobChangeOrderPostings];
        const ready = (source) => source.matchesJob && !source.isLoading && !source.error;
        const sectionUrl = section => jobRecordUrl(jobRouteKey(selectedJob, jobs), 'financials', section);
        function openFinancialSection(section) {
          const url = sectionUrl(section);
          if (!url || url === location.pathname) return;
          // The V2 view already confirmed discarding in its own click handler.
          // Browser Back/Forward and all other navigation still go through the blocker.
          financialSectionNavigationApproved.current = url;
          try { navigate(url, {state: {jobsDirectory: location.state?.jobsDirectory}}); }
          finally { financialSectionNavigationApproved.current = null; }
        }
        return <FinancialsV2 key={selectedJob.id}
          section={recordRoute ? recordRoute.financialSection || 'overview' : undefined}
          sectionUrl={recordRoute ? sectionUrl : undefined}
          onSectionChange={recordRoute ? openFinancialSection : undefined}
          job={selectedJob}
          divisions={ready(jobBudget) ? jobBudget.divisions : []}
          onSovReload={jobRevenue.reload}
          lines={ready(jobBudget) ? jobBudget.lines.map(row=>({...row,description:financialLineDescription(row),currentBudget:ready(jobChangeOrderPostings)?budgetLineRevisedBudget(row):null})) : null}
          sov={ready(jobRevenue) ? jobRevenue.lines : null}
          orders={ready(jobChangeOrders) ? jobChangeOrders.rows : null}
          postings={ready(jobChangeOrderPostings) ? jobChangeOrderPostings.rows : null}
          waiting={sources.some(source=>!source.matchesJob || source.isLoading)}
          issues={sources.some(source=>Boolean(source.error))}
          canManage={canApproveSelectedBudget}
          canSeeProtected={canViewProtectedProjectFinancials}
          onDirty={setV2FinancialsDirty}
          onSaveBudget={patches=>saveJobForecast(selectedJob.id,patches)}
          onLegacy={()=>setLegacyFinancialsLocation(location.key)}
          onBilling={signedAmount=>guardPermit(()=>{setV2BillingContext({jobId:selectedJob.id,signedAmount});setActiveTab('billing');})}
          onQuick={()=>setForecastJobId(selectedJob.id)}
          onOpenChange={row=>guardPermit(()=>{setApprovedAdjustmentJob(row?selectedJob.id:null);if(row)setChangeOrderWorkspaceOrder(row);setActiveTab('change_orders');})}
          onViewEstimate={()=>guardPermit(()=>setActiveTab('details'))}
        />;
      }
      if (activeTab === 'financials' && showFinancialsWorkspace) {
        return <FinancialsPreview key={selectedJob.id}
          title={[selectedJob.job_number, selectedJob.name || selectedJob.job_name].filter(Boolean).join(' · ')}
          lines={jobBudget.lines.map(row => ({ ...row, currentBudget: budgetLineRevisedBudget(row), description: financialLineDescription(row) }))}
          isLoading={jobBudget.isLoading} loadError={jobBudget.error}
          onClose={() => setFinancialsWorkspaceJobId(null)}
          onSave={(patches) => saveJobForecast(selectedJob.id, patches)} />;
      }
      const manualChangeTotal = sumField(jobBudget.lines, 'budget_change_amount');
      const approvedChangeOrderTotal = [...approvedChangeOrderCostByBudgetLineId.values()]
        .reduce((total, amount) => total + amount, 0);
      const changeTotal = manualChangeTotal + approvedChangeOrderTotal;
      const originalFinancialTotal = sumField(jobBudget.lines, 'budget_amount');
      const financialRevisedTotal = jobBudget.lines.reduce((total, line) => total + budgetLineRevisedBudget(line), 0);
      const budgetOverrideCount = jobBudget.lines.filter(hasCurrentBudgetOverride).length;
      const actualTotal = sumField(jobBudget.lines, 'actual_cost_amount');
      const remainingBudgetTotal = signedBudgetBalance(financialRevisedTotal, actualTotal);
      const committedTotal = sumField(jobBudget.lines, 'committed_cost_amount');
      const forecastFinalTotal = jobBudget.lines.reduce((total, line) => total + forecastFinal(line), 0);
      const forecastedRemainingBudgetTotal = financialRevisedTotal - forecastFinalTotal;
      const scheduledRevenueTotal = sumField(jobRevenue.lines, 'scheduled_value_amount');
      const revisedRevenueTotal = jobRevenue.lines.reduce((total, line) => total + revisedRevenue(line), 0);
      const billedRevenueTotal = sumField(jobRevenue.lines, 'billed_to_date_amount');
      const remainingBillingTotal = revisedRevenueTotal - billedRevenueTotal;
      const showFinancialsLanding = import.meta.env.VITE_APP_ENV === 'staging' && activeTab === 'financials' && !isEditingDivisionNames;
      const summaryReady = source => source.matchesJob && !source.isLoading && !source.error;
      const landingOrders = summaryReady(jobChangeOrders) ? jobChangeOrders.rows : null;
      const landingSov = summaryReady(jobRevenue) ? jobRevenue.lines : null;
      const landingBudget = summaryReady(jobBudget) && summaryReady(jobChangeOrderPostings) && jobBudget.lines.length > 0;
      const executionLines = landingBudget ? jobBudget.lines.filter(row => row.category !== 'ohp_fee') : [];
      const executionBudget = executionLines.length ? executionLines.reduce((total, row) => total + effectiveCurrentBudget(row), 0) : null;
      const executionActual = executionLines.length ? sumField(executionLines, 'actual_cost_amount') : null;
      const explicitForecast = executionLines.some(row => Number(row.forecast_final_amount) !== 0 && Number.isFinite(Number(row.forecast_final_amount)));
      const contractSummary = showFinancialsLanding ? financialContractSummary({
        // Current job schema has no confirmed-original-contract field. Do not substitute SOV, cost or estimate.
        original: null, changeOrders: landingOrders, sovLines: landingSov,
      }) : null;
      const estimatedProfit = jobBudget.lines
        .filter((line) => line.category === 'ohp_fee')
        .reduce((total, line) => total + budgetLineRevisedBudget(line), 0);
      const projectedGrossProfit = revisedRevenueTotal - forecastFinalTotal;
      const projectedMargin = revisedRevenueTotal ? projectedGrossProfit / revisedRevenueTotal : null;
      const budgetLineRemaining = (row) => signedBudgetBalance(budgetLineRevisedBudget(row), row.actual_cost_amount);
      const budgetLineForecastedRemaining = (row) => budgetLineRevisedBudget(row) - forecastFinal(row);
      const budgetLineCanDelete = (row) => [
        row.budget_amount, row.current_budget_override_amount, row.budget_change_amount,
        row.actual_cost_amount, row.committed_cost_amount, row.forecast_to_complete_amount,
        row.forecast_final_amount, row.schedule_of_values_amount,
      ].every((value) => Number(value || 0) === 0);
      const revenueLineCanDelete = (row) => [
        row.scheduled_value_amount, row.approved_change_amount, row.billed_to_date_amount,
      ].every((value) => Number(value || 0) === 0);
      const updateInlineBudgetField = (field, value) => {
        setBudgetForm((current) => {
          const next = {
            ...current,
            [field]: value,
            error: null,
            success: '',
          };
          if (field === 'budget_amount' && current.forecast_final_overridden !== true) {
            next.forecast_final_amount = value;
          }
          if (field === 'forecast_final_amount') {
            next.forecast_final_overridden = true;
          }
          return next;
        });
      };
      const isEditingBudgetRow = (row) => budgetForm.id === row.id
        || (isAddingBudgetLine && row.id === '__new_budget_line__');
      const budgetRows = isAddingBudgetLine
        ? [...jobBudget.lines, { ...budgetForm, id: '__new_budget_line__', _divisionContext:budgetForm.division_context }]
        : jobBudget.lines;
      const revenueRows = isAddingRevenueLine
        ? [...jobRevenue.lines, { ...DEFAULT_REVENUE_FORM, id: '__new_revenue_line__' }]
        : jobRevenue.lines;
      const revenueGroups = [...revenueRows.reduce((groups, row) => {
        const division = revenueDivisionLabel(row);
        const key=row.source_project_division_id || row.source_project_division?.id || String(row.sov_line || '').match(/^\d{2}/)?.[0] || 'unassigned';
        const group = groups.get(key) || { label:division, rows: [], sortOrder: revenueDivisionSortOrder(row) };
        group.rows.push(row);
        groups.set(key, group);
        return groups;
      }, new Map()).entries()].sort(([, left], [, right]) => left.sortOrder - right.sortOrder);
      const budgetGroups=groupFinancialDivisions(budgetRows,{projectDivisions:jobBudget.divisions,catalogueDivisions:financialMasterDivisions});
      const inlineBudgetInput = (row, field, label) => (
        isEditingBudgetRow(row) ? (
          <input
            aria-label={`${label} for ${row.description || 'financial line'}`}
            className="job-financials-table-input"
            type="number"
            min="0"
            step="0.01"
            value={budgetForm[field]}
            onChange={(event) => updateInlineBudgetField(field, event.target.value)}
            disabled={budgetForm.isSaving}
            autoFocus={field === budgetEditFocusField}
          />
        ) : null
      );
      const financialValue = (value) => <span className={Number(value || 0) !== 0 ? 'job-financials-value--populated' : ''}>{formatMoney(value)}</span>;
      const editableBudgetValue = (row, field, content, label) => canProposeSelectedBudget ? (
        <button type="button" className="job-financials-value-button" onClick={() => startBudgetEdit(row, field)} aria-label={`Edit ${label} for ${row.description || 'financial line'}`}>
          {content}
        </button>
      ) : content;
      const updateInlineRevenueField = (field, value) => {
        setRevenueForm((current) => ({ ...current, [field]: value, error: null, success: '' }));
      };
      const isEditingRevenueRow = (row) => revenueForm.id === row.id
        || (isAddingRevenueLine && row.id === '__new_revenue_line__');
      const inlineRevenueInput = (row, field, label, type = 'number') => (
        isEditingRevenueRow(row) ? (
          <input
            aria-label={`${label} for ${row.description || 'revenue line'}`}
            className="job-financials-table-input"
            type={type}
            min={type === 'number' ? '0' : undefined}
            step={type === 'number' ? '0.01' : undefined}
            value={revenueForm[field]}
            onChange={(event) => updateInlineRevenueField(field, event.target.value)}
            disabled={revenueForm.isSaving}
            autoFocus={field === revenueEditFocusField}
          />
        ) : null
      );
      const editableRevenueValue = (row, field, content, label) => canProposeSelectedBudget ? (
        <button type="button" className="job-financials-value-button" onClick={() => startRevenueEdit(row, field)} aria-label={`Edit ${label} for ${row.description || 'revenue line'}`}>
          {content}
        </button>
      ) : content;
      const budgetColumns = [
        {
          key: 'category',
          header: 'Category',
          render: (row) => isEditingBudgetRow(row) ? (
            <select aria-label={`Category for ${row.description || 'financial line'}`} className="job-financials-table-input" value={budgetForm.category} onChange={(event) => updateInlineBudgetField('category', event.target.value)} disabled={budgetForm.isSaving} autoFocus={budgetEditFocusField === 'category'}>
              {BUDGET_CATEGORY_OPTIONS.map((category) => <option key={category} value={category}>{formatBudgetCategory(category)}</option>)}
            </select>
          ) : editableBudgetValue(row, 'category', formatBudgetCategory(row.category), 'category'),
        },
        {
          key: 'is_protected_financial',
          header: 'Access',
          render: (row) => isEditingBudgetRow(row) ? (
            <label className="job-financials-protected-toggle">
              <input
                type="checkbox"
                checked={budgetForm.is_protected_financial === true}
                onChange={(event) => updateInlineBudgetField('is_protected_financial', event.target.checked)}
                disabled={budgetForm.isSaving || permissions?.canViewProtectedProjectFinancials !== true}
              />
              <span>Protected</span>
            </label>
          ) : editableBudgetValue(row, 'is_protected_financial', row.is_protected_financial ? 'Protected' : 'Standard', 'financial access'),
        },
        {
          key: 'cost_code',
          header: 'Cost code',
          render: (row) => isEditingBudgetRow(row) ? <><input aria-label={`Cost code for ${row.description || 'financial line'}`} className="job-financials-table-input" type="text" list="job-catalogue-code-options" value={budgetForm.cost_code} onChange={(event) => updateInlineBudgetField('cost_code', event.target.value)} disabled={budgetForm.isSaving || Boolean(row._financialName?.catalogue_line_id)} autoFocus={budgetEditFocusField === 'cost_code'} /><datalist id="job-catalogue-code-options">{financialCatalogue.map(code=><option key={code.id} value={code.cost_code}>{code.description}</option>)}</datalist>{isAddingBudgetLine?<label><input type="checkbox" checked={budgetForm.is_job_only_custom} onChange={event=>updateInlineBudgetField('is_job_only_custom',event.target.checked)}/>Job-only custom line</label>:null}</> : row._financialName?.catalogue_line_id ? row.cost_code : editableBudgetValue(row, 'cost_code', row.cost_code || '—', 'cost code'),
        },
        {
          key: 'description',
          header: 'Description',
          render: (row) => isEditingBudgetRow(row) ? <input aria-label="Financial line description" className="job-financials-table-input job-financials-table-input--description" type="text" value={budgetForm.description} onChange={(event) => updateInlineBudgetField('description', event.target.value)} disabled={budgetForm.isSaving || Boolean(row._financialName?.catalogue_line_id)} autoFocus={budgetEditFocusField === 'description'} /> : <div>{row._financialName?.catalogue_line_id ? <strong>{financialLineDescription(row) || 'Untitled budget line'}</strong> : editableBudgetValue(row, 'description', <strong>{financialLineDescription(row) || 'Untitled budget line'}</strong>, 'description')}<FinancialNameOverride line={row} canPropose={canProposeSelectedBudget && !budgetForm.id && !isAddingBudgetLine} canApprove={canApproveSelectedBudget} onSaved={jobBudget.reload}/></div>,
        },
        { key: 'budget_amount', header: 'Original Budget', render: (row) => inlineBudgetInput(row, 'budget_amount', 'Original budget') || editableBudgetValue(row, 'budget_amount', financialValue(row.budget_amount), 'original estimate'), align: 'right' },
        { key: 'budget_change_amount', header: 'Changes', render: (row) => inlineBudgetInput(row, 'budget_change_amount', 'Budget changes') || editableBudgetValue(row, 'budget_change_amount', financialValue((Number(row.budget_change_amount) || 0) + budgetLineChangeOrderAmount(row)), 'budget changes'), align: 'right' },
        { key: 'revised_budget', header: 'Current Budget', width: '140px', render: (row) => <CurrentBudgetCell
          line={isEditingBudgetRow(row) ? { ...row, ...buildBudgetPayload() } : row} changeOrders={budgetLineChangeOrderAmount(row)} editing={isEditingBudgetRow(row)}
          value={budgetForm.current_budget_override_amount} onChange={(value) => updateInlineBudgetField('current_budget_override_amount', value)}
          onEdit={canProposeSelectedBudget ? () => startBudgetEdit(row, 'current_budget_override_amount') : undefined}
          disabled={budgetForm.isSaving} />, align: 'right' },
        { key: 'actual_cost_amount', header: 'Actual Costs', render: (row) => inlineBudgetInput(row, 'actual_cost_amount', 'Actual costs') || editableBudgetValue(row, 'actual_cost_amount', financialValue(row.actual_cost_amount), 'actual costs'), align: 'right' },
        { key: 'committed_cost_amount', header: 'Committed Costs', render: (row) => inlineBudgetInput(row, 'committed_cost_amount', 'Committed costs') || editableBudgetValue(row, 'committed_cost_amount', financialValue(row.committed_cost_amount), 'committed costs'), align: 'right' },
        { key: 'remaining_budget', header: 'Remaining Budget', render: (row) => {
          const health = classifyBudgetHealth(budgetLineRevisedBudget(row), row.actual_cost_amount, { signedRemaining: true });
          return <span className={`job-budget-health-cell ${budgetBalanceClass(budgetLineRemaining(row))}`}><strong>{formatMoney(budgetLineRemaining(row))}</strong><span className={`job-budget-health-badge job-budget-health-badge--${health.state}`}>{health.label}{health.remainingPercent === null ? '' : ` · ${Math.max(0, health.remainingPercent).toFixed(1)}% left`}</span></span>;
        }, align: 'right' },
        { key: 'forecast_to_complete_amount', header: 'Monthly Forecast', render: (row) => inlineBudgetInput(row, 'forecast_to_complete_amount', 'Monthly forecast') || editableBudgetValue(row, 'forecast_to_complete_amount', financialValue(row.forecast_to_complete_amount), 'monthly forecast'), align: 'right' },
        {
          key: 'forecast_final',
          header: 'Completion Forecast',
          render: (row) => inlineBudgetInput(row, 'forecast_final_amount', 'Completion forecast') || editableBudgetValue(row, 'forecast_final_amount', financialValue(forecastFinal(row)), 'completion forecast'),
          align: 'right',
        },
        { key: 'forecasted_remaining_budget', header: 'Forecasted Remaining Budget', render: (row) => formatMoney(budgetLineForecastedRemaining(row)), align: 'right' },
        {
          key: 'note',
          header: 'Notes',
          render: (row) => isEditingBudgetRow(row) ? <input aria-label={`Notes for ${row.description || 'financial line'}`} className="job-financials-table-input job-financials-table-input--description" type="text" value={budgetForm.note} onChange={(event) => updateInlineBudgetField('note', event.target.value)} disabled={budgetForm.isSaving} autoFocus={budgetEditFocusField === 'note'} /> : editableBudgetValue(row, 'note', row.note || '-', 'notes'),
        },
        {
          key: 'actions',
          header: 'Actions',
          render: (row) => {
            if (!canProposeSelectedBudget) return 'Read only';
            if (isEditingBudgetRow(row)) {
              return (
                <div className="job-buyout-actions job-financials-table-actions">
                  <input aria-label={`Change reason for ${row.description || 'financial line'}`} className="job-financials-table-input" type="text" value={budgetForm.change_reason} onChange={(event) => updateInlineBudgetField('change_reason', event.target.value)} placeholder="Reason if changing protected fields" disabled={budgetForm.isSaving} />
                  <button type="button" className="primary-button" onClick={() => handleBudgetSave()} disabled={budgetForm.isSaving || !budgetForm.description.trim()}>
                    {budgetForm.isSaving ? 'Saving...' : 'Save'}
                  </button>
                  <button type="button" className="secondary-button" onClick={resetBudgetForm} disabled={budgetForm.isSaving}>Cancel</button>
                </div>
              );
            }
            return (
              <div className="job-buyout-actions">
                <button type="button" className="secondary-button" onClick={() => startBudgetEdit(row)} disabled={budgetForm.isSaving}>
                  Edit
                </button>
                {canApproveSelectedBudget ? <button type="button" className="secondary-button secondary-button--danger" onClick={() => handleBudgetArchive(row)} disabled={budgetForm.isSaving}>
                  Archive
                </button> : null}
                {canApproveSelectedBudget && budgetLineCanDelete(row) ? <button type="button" className="secondary-button secondary-button--danger" onClick={() => handleEmptyFinancialDelete('budget-delete', row)} disabled={budgetForm.isSaving}>Delete</button> : null}
              </div>
            );
          },
        },
      ];
      const revenueColumns = [
        {
          key: 'sov_line',
          header: 'SOV Line',
          render: (row) => inlineRevenueInput(row, 'sov_line', 'SOV line', 'text') || editableRevenueValue(row, 'sov_line', row.sov_line || '-', 'SOV line'),
        },
        {
          key: 'description',
          header: 'Description',
          render: (row) => isEditingRevenueRow(row) ? <input aria-label="Revenue line description" className="job-financials-table-input job-financials-table-input--description" type="text" value={revenueForm.description} onChange={(event) => updateInlineRevenueField('description', event.target.value)} disabled={revenueForm.isSaving} autoFocus={revenueEditFocusField === 'description'} /> : editableRevenueValue(row, 'description', <strong>{row.description || 'Untitled revenue line'}</strong>, 'description'),
        },
        { key: 'scheduled_value_amount', header: 'Scheduled Value', render: (row) => inlineRevenueInput(row, 'scheduled_value_amount', 'Scheduled value') || editableRevenueValue(row, 'scheduled_value_amount', formatMoney(row.scheduled_value_amount), 'scheduled value'), align: 'right' },
        { key: 'fee_treatment', header: 'Fee Treatment', render: (row) => row.note?.startsWith('Internal OH&P / Fee source') ? <StatusBadge tone="neutral">Distributed source · {formatMoney(row.source_original_budget_amount)}</StatusBadge> : Number(row.allocated_fee_amount || 0) !== 0 ? <StatusBadge tone="warn">Includes {formatMoney(row.allocated_fee_amount)} fee</StatusBadge> : 'Separate / none' },
        { key: 'approved_change_amount', header: 'Approved Changes', render: (row) => inlineRevenueInput(row, 'approved_change_amount', 'Approved changes') || editableRevenueValue(row, 'approved_change_amount', formatMoney(row.approved_change_amount), 'approved changes'), align: 'right' },
        { key: 'revised_contract_value', header: 'Revised Contract Value', render: (row) => formatMoney(revisedRevenue(row)), align: 'right' },
        { key: 'billed_to_date_amount', header: 'Billed to Date', render: (row) => inlineRevenueInput(row, 'billed_to_date_amount', 'Billed to date') || editableRevenueValue(row, 'billed_to_date_amount', formatMoney(row.billed_to_date_amount), 'billed to date'), align: 'right' },
        { key: 'remaining_to_bill', header: 'Remaining to Bill', render: (row) => formatMoney(remainingToBill(row)), align: 'right' },
        { key: 'percent_billed', header: '% Billed', render: (row) => formatPercent(billedPercent(row)), align: 'right' },
        {
          key: 'note',
          header: 'Notes',
          render: (row) => isEditingRevenueRow(row) ? <input aria-label={`Notes for ${row.description || 'revenue line'}`} className="job-financials-table-input job-financials-table-input--description" type="text" value={revenueForm.note} onChange={(event) => updateInlineRevenueField('note', event.target.value)} disabled={revenueForm.isSaving} autoFocus={revenueEditFocusField === 'note'} /> : editableRevenueValue(row, 'note', row.note || '-', 'notes'),
        },
        {
          key: 'actions',
          header: 'Actions',
          render: (row) => {
            if (!canProposeSelectedBudget) return 'Read only';
            if (isEditingRevenueRow(row)) {
              return (
                <div className="job-buyout-actions job-financials-table-actions">
                  <input aria-label={`Change reason for ${row.description || 'revenue line'}`} className="job-financials-table-input" type="text" value={revenueForm.change_reason} onChange={(event) => updateInlineRevenueField('change_reason', event.target.value)} placeholder="Reason" disabled={revenueForm.isSaving} />
                  <button type="button" className="primary-button" onClick={() => handleRevenueSave()} disabled={revenueForm.isSaving || !revenueForm.description.trim()}>
                    {revenueForm.isSaving ? 'Saving...' : 'Save'}
                  </button>
                  <button type="button" className="secondary-button" onClick={resetRevenueForm} disabled={revenueForm.isSaving}>Cancel</button>
                </div>
              );
            }
            return (
              <div className="job-buyout-actions">
                <button type="button" className="secondary-button" onClick={() => startRevenueEdit(row)} disabled={revenueForm.isSaving}>
                  Edit
                </button>
                <button type="button" className="secondary-button secondary-button--danger" onClick={() => handleRevenueArchive(row)} disabled={revenueForm.isSaving}>
                  Archive
                </button>
                {canApproveSelectedBudget && revenueLineCanDelete(row) ? <button type="button" className="secondary-button secondary-button--danger" onClick={() => handleEmptyFinancialDelete('revenue-delete', row)} disabled={revenueForm.isSaving}>Delete</button> : null}
              </div>
            );
          },
        },
      ];

      if (activeTab === 'billing') {
        return (
          <>
            {isV2Billing && <div className="job-financials-quick-actions"><button type="button" className="secondary-button" onClick={()=>{setLegacyFinancialsLocation(null);setV2BillingContext(null);setActiveTab('financials');}}>Back to Financials V2</button></div>}
            <div className="summary-grid summary-grid--compact">
              <SummaryCard label="Scheduled Value" value={formatMoney(scheduledRevenueTotal)} detail={`${jobRevenue.lines.length} active SOV line${jobRevenue.lines.length === 1 ? '' : 's'}`} />
              <SummaryCard label={isV2Billing ? "Revised SOV allocation" : "Revised Contract"} value={formatMoney(revisedRevenueTotal)} detail={isV2Billing ? "Scheduled value plus adjustments allocated to SOV" : "Scheduled value plus approved changes"} />
              <SummaryCard label="Billed to Date" value={formatMoney(billedRevenueTotal)} detail="Revenue billed through current applications" />
              <SummaryCard label="Remaining to Bill" value={formatMoney(remainingBillingTotal)} detail="Revised contract less billed revenue" tone={remainingBillingTotal < 0 ? 'warn' : 'good'} />
              {canViewProtectedProjectFinancials ? <SummaryCard label="Estimated Profit" value={formatMoney(estimatedProfit)} detail="OH&P / Fee financial lines" tone={estimatedProfit > 0 ? 'good' : 'default'} /> : null}
            </div>
            <JobFinancialProposalQueue jobId={selectedJob.id} enabled={canApproveSelectedBudget} onApplied={() => { jobBudget.reload(); jobRevenue.reload(); }} />
            <section className="job-financials-section" aria-label="Schedule of values revenue">
              <Toolbar
                eyebrow="Billing"
                title="Schedule of values"
                description={`${formatMoney(scheduledRevenueTotal)} scheduled value across ${jobRevenue.lines.length} active SOV line${jobRevenue.lines.length === 1 ? '' : 's'}.`}
                actions={null}
              />
              <SovBuilder jobId={selectedJob.id} department={selectedJob.division} feePresentationMode={selectedJob.billing_fee_presentation || 'distributed'} canManage={canApproveSelectedBudget} canAddLine={canProposeSelectedBudget} activeLines={jobRevenue.lines} defaultContractAmount={isV2Billing ? v2BillingContext.signedAmount : originalFinancialTotal} onAddLine={startRevenueAdd} onComplete={jobRevenue.reload} />
              <BillingActions reconcileBeforeRecord={isV2Billing} jobId={selectedJob.id} canManage={canApproveSelectedBudget} canCorrect={permissions.canDeveloperDataCorrection === true} onComplete={jobRevenue.reload} />
              {revenueGroups.length > 1 ? <div className="job-financials-quick-actions"><button type="button" className="secondary-button" onClick={() => setCollapsedRevenueDivisions(Object.fromEntries(revenueGroups.map(([key]) => [key, false])))}>Expand All</button><button type="button" className="secondary-button" onClick={() => setCollapsedRevenueDivisions(Object.fromEntries(revenueGroups.map(([key]) => [key, true])))}>Collapse All</button></div> : null}
              {revenueGroups.map(([division, group]) => {
                const isCollapsed = collapsedRevenueDivisions[division] !== false;
                const divisionScheduled = sumField(group.rows, 'scheduled_value_amount');
                const divisionBilled = sumField(group.rows, 'billed_to_date_amount');
                const divisionRemaining = group.rows.reduce((sum, row) => sum + remainingToBill(row), 0);
                return <section className="job-budget-division" key={division}><div className="job-budget-division__header"><button type="button" className="job-budget-division__toggle" onClick={() => setCollapsedRevenueDivisions((current) => ({ ...current, [division]: !isCollapsed }))}><span className="job-budget-division__title"><span>{isCollapsed ? '▸' : '▾'} {division}</span><small>{group.rows.length} SOV line{group.rows.length === 1 ? '' : 's'}</small></span><span className="job-budget-division__metrics job-budget-division__metrics--billing"><span><small>Scheduled</small><strong>{formatMoney(divisionScheduled)}</strong></span><span><small>Billed</small><strong>{formatMoney(divisionBilled)}</strong></span><span className={divisionRemaining < 0 ? 'is-negative' : 'is-positive'}><small>Remaining</small><strong>{formatMoney(divisionRemaining)}</strong></span></span></button></div>{!isCollapsed ? <DataTable columns={revenueColumns} rows={group.rows} getRowKey={(row) => row.id} permissions={permissions} isLoading={jobRevenue.isLoading} error={jobRevenue.error} dense minWidth="1500px" emptyTitle="No SOV lines for this division" emptyDescription="Add an SOV line to begin billing this division." /> : null}</section>;
              })}
              {!jobRevenue.isLoading && !jobRevenue.error && !revenueGroups.length ? <StatePanel tone="neutral" title="No SOV revenue lines" description="Add SOV lines to track scheduled value, billed revenue, remaining billing, and projected margin." compact /> : null}
              {revenueForm.error ? (
                <StatePanel tone="danger" eyebrow="Revenue Save Failed" title="Revenue line was not saved" description={revenueForm.error.message || 'Unexpected revenue error.'} compact />
              ) : null}
              {revenueForm.success ? (
                <StatePanel tone="success" eyebrow="Saved" title="Revenue line saved" description={revenueForm.success} compact />
              ) : null}
            </section>
          </>
        );
      }

      return (
        <>
          {showLegacyFinancials && !isEditingDivisionNames && <header className="fin2-heading"><div><span className="eyebrow">Jobs / Financials</span><h2>Legacy Financials</h2><p>The previous workspace. Both versions use the same saved job records.</p></div><button type="button" className="secondary-button" disabled={hasActiveEdit} onClick={()=>setLegacyFinancialsLocation(null)}>Back to Financials V2</button></header>}
          {budgetForm.error || budgetForm.success ? <div ref={budgetFeedbackRef} tabIndex={-1} role={budgetForm.error ? 'alert' : 'status'}>
            <StatePanel tone={budgetForm.error ? 'danger' : 'success'} title={budgetForm.error ? 'Financial line not saved' : 'Financial line saved'} description={budgetForm.error ? budgetForm.error.message : budgetForm.success} compact />
          </div> : null}
          {showFinancialsLanding ? <FinancialsLanding
            contract={contractSummary}
            budget={{ detailed: landingBudget && canViewProtectedProjectFinancials ? financialRevisedTotal : null, execution: executionBudget, actual: executionActual, remaining: executionBudget == null ? null : signedBudgetBalance(executionBudget, executionActual) }}
            billing={{ billed: landingSov?.length ? billedRevenueTotal : null }}
            forecasting={{ completion: explicitForecast ? sumField(executionLines, 'forecast_final_amount') : null }}
            loading={[jobBudget, jobRevenue, jobChangeOrders, jobChangeOrderPostings].some(source => !source.matchesJob || source.isLoading)}
            hasIssues={Boolean(jobBudget.error || jobRevenue.error || jobChangeOrders.error || jobChangeOrderPostings.error || (landingOrders && contractSummary.approved == null))}
            canViewDetailed={canViewProtectedProjectFinancials}
            navigationBlocked={hasActiveEdit}
            onDetails={() => { const details = document.getElementById('job-financial-detail'); details?.focus({ preventScroll: true }); details?.scrollIntoView({ block: 'start' }); }}
            onBilling={() => guardPermit(() => { if (!hasActiveEdit) setActiveTab('billing'); })}
            onChangeOrders={() => guardPermit(() => { if (!hasActiveEdit) { setApprovedAdjustmentJob(selectedJob.id); setActiveTab('change_orders'); } })}
            onForecast={canApproveSelectedBudget && !hasActiveEdit && landingBudget ? () => setFinancialsWorkspaceJobId(selectedJob.id) : null}
            onQuickForecast={() => setForecastJobId(selectedJob.id)}
          /> : <div className="summary-grid summary-grid--compact">
            <SummaryCard label="Current Budget" value={formatMoney(financialRevisedTotal)} detail={`${formatMoney(changeTotal)} in changes; ${budgetOverrideCount} manual overrides`} />
            <SummaryCard label="Actual Costs" value={formatMoney(actualTotal)} detail="Costs posted to date" />
            <SummaryCard label="Remaining Budget" value={formatMoney(remainingBudgetTotal)} detail="Current budget minus actual costs" tone={remainingBudgetTotal < 0 ? 'danger' : remainingBudgetTotal > 0 ? 'good' : 'default'} />
            <SummaryCard label="Committed Costs" value={formatMoney(committedTotal)} detail="Buyout or committed exposure" />
            <SummaryCard label="Completion Forecast" value={formatMoney(forecastFinalTotal)} detail="Expected total cost at completion" />
            <SummaryCard label="Forecasted Remaining Budget" value={formatMoney(forecastedRemainingBudgetTotal)} detail="Current budget minus completion forecast" tone={forecastedRemainingBudgetTotal < 0 ? 'warn' : forecastedRemainingBudgetTotal > 0 ? 'good' : 'default'} />
            {canViewProtectedProjectFinancials ? <SummaryCard label="Estimated Profit" value={formatMoney(estimatedProfit)} detail="OH&P / Fee financial lines" tone={estimatedProfit > 0 ? 'good' : 'default'} /> : null}
            {canViewProtectedProjectFinancials ? <SummaryCard label="Projected Gross Profit" value={formatMoney(projectedGrossProfit)} detail={projectedMargin == null ? 'Add SOV revenue lines' : `${formatPercent(projectedMargin)} projected margin`} tone={projectedGrossProfit < 0 ? 'warn' : 'good'} /> : null}
          </div>}

          <div id="job-financial-detail" tabIndex={-1} />
          <Toolbar
            eyebrow="Cost Control"
            title="Budget and cost forecast"
            description="Manage the job budget, costs, and forecasts by cost code."
            actions={<button type="button" className="secondary-button" onClick={() => setFinancialExportOpen(true)}>Export Financials</button>}
          />
          <FinancialExportDialog open={financialExportOpen} onClose={() => setFinancialExportOpen(false)} job={selectedJob} lines={jobBudget.lines} changeOrderByLineId={approvedChangeOrderCostByBudgetLineId} projectDivisions={jobBudget.divisions} catalogueDivisions={financialMasterDivisions} />
          <JobFinancialProposalQueue jobId={selectedJob.id} enabled={canApproveSelectedBudget} onApplied={() => { jobBudget.reload(); jobRevenue.reload(); }} />
          {canProposeSelectedBudget ? (
            <div className="job-financials-quick-actions">
              {import.meta.env.VITE_APP_ENV === 'staging' && canApproveSelectedBudget ? <button type="button" className="primary-button" disabled={hasActiveEdit || jobBudget.isLoading || Boolean(jobBudget.error)} onClick={() => setFinancialsWorkspaceJobId(selectedJob.id)}>Open Financials Workspace</button> : null}
              {canApproveSelectedBudget ? <button type="button" className={import.meta.env.VITE_APP_ENV === 'staging' ? 'secondary-button' : 'primary-button'} disabled={hasActiveEdit || jobBudget.isLoading || Boolean(jobBudget.error)} onClick={() => setForecastJobId(selectedJob.id)}>Open Forecast</button> : null}
              {canApproveSelectedBudget ? <button type="button" className="primary-button" onClick={() => setIsBudgetTemplateOpen(true)}>Build from Template</button> : null}
              <button type="button" className="secondary-button" disabled={isAddingBudgetLine || budgetForm.isSaving || Boolean(budgetForm.id)} aria-expanded={isBudgetDivisionPickerOpen} onClick={() => setIsBudgetDivisionPickerOpen((current) => !current)}>Add Financial Line</button>
              {canApproveSelectedBudget ? <button type="button" className="secondary-button" onClick={() => setIsBudgetBulkInputOpen((current) => !current)}>{isBudgetBulkInputOpen ? 'Close Bulk Input' : 'Bulk Input'}</button> : null}
              {canApproveSelectedBudget ? <button type="button" className="secondary-button" onClick={() => setIsBudgetImportOpen(true)} {...uiElementAttributes('FUNCTION', 'Import Cost Report')}>Import Cost Report</button> : null}
            </div>
          ) : null}
          {isBudgetDivisionPickerOpen ? <FinancialLineDivisionPicker key={selectedJob.id} jobId={selectedJob.id} onClose={() => setIsBudgetDivisionPickerOpen(false)} onSelect={startBudgetAdd} /> : null}
          {budgetTemplateAction.success ? <StatePanel tone="success" title="Financial template applied" description={budgetTemplateAction.success} compact /> : null}
          {isBudgetTemplateOpen ? <div className="ng-dialog-root"><div className="ng-dialog-scrim is-open" /><section className="ng-dialog financial-setup-dialog" role="dialog" aria-modal="true" aria-labelledby="budget-template-title">
            <header className="ng-dialog__header"><div><span className="eyebrow">Financial setup</span><h3 id="budget-template-title">Build budget from template</h3><p className="ng-dialog__description">Select the project Divisions you need. This adds their cost-code lines with zero amounts; it does not change an existing budget.</p></div><button type="button" className="icon-button" onClick={() => setIsBudgetTemplateOpen(false)} aria-label="Close budget template">×</button></header>
            {financialCatalogue.length ? <>
              <div className="financial-export-section__heading"><strong>Project Divisions</strong><div className="financial-export-quick-actions"><button type="button" className="text-button" onClick={() => setCatalogueSelectedIds(financialCatalogue.map((line) => line.id))}>Select all</button><button type="button" className="text-button" onClick={() => setCatalogueSelectedIds([])}>Clear</button></div></div>
              <div className="financial-export-divisions">{catalogueDivisions.map((division) => {
                const members = financialCatalogue.filter((line) => line.division_code === division.code);
                const selected = members.filter((line) => catalogueSelectedIds.includes(line.id)).length;
                return <label key={division.code}><input type="checkbox" checked={selected === members.length} onChange={(event) => setCatalogueSelectedIds((current) => event.target.checked ? [...new Set([...current, ...members.map((line) => line.id)])] : current.filter((id) => !members.some((line) => line.id === id)))} /><span><strong>{financialDivisionLabel(division.code, division.name)}</strong><small>{selected} of {members.length} cost-code lines selected</small></span></label>;
              })}</div>
              <div className="financial-export-section"><label><span>Find individual cost codes</span><input value={catalogueSearch} onChange={(event) => setCatalogueSearch(event.target.value)} placeholder="Search code or description" /></label><div className="financial-setup-lines">{visibleCatalogueLines.map((line) => <label key={line.id}><input type="checkbox" checked={catalogueSelectedIds.includes(line.id)} onChange={(event) => setCatalogueSelectedIds((current) => event.target.checked ? [...current, line.id] : current.filter((id) => id !== line.id))} /><span>{line.cost_code} — {financialLineDescription(line)}</span></label>)}</div></div>
              <p className="muted-copy">{catalogueSelectedIds.length} lines selected. Existing matching financial amounts will be preserved.</p>
            </> : <StatePanel tone="warn" title="No template lines loaded" description="The shared financial-line catalogue is empty in this environment. You can add a line manually; the template catalogue must be seeded before division selection is available." compact />}
            {budgetTemplateAction.error ? <StatePanel tone="danger" title="Template could not be applied" description={budgetTemplateAction.error.message} compact /> : null}
            <footer className="ng-dialog__actions"><button type="button" className="ng-dialog__button" onClick={() => setIsBudgetTemplateOpen(false)}>Cancel</button><button type="button" className="ng-dialog__button ng-dialog__button--primary" onClick={applySelectedCatalogueLines} disabled={!catalogueSelectedIds.length || Boolean(budgetTemplateAction.key)}>{budgetTemplateAction.key ? 'Adding…' : 'Add selected lines'}</button></footer>
          </section></div> : null}
          {isBudgetImportOpen ? <div className="ng-dialog-root"><div className="ng-dialog-scrim is-open" /><form className="ng-dialog financial-setup-dialog" role="dialog" aria-modal="true" aria-labelledby="budget-import-title" onSubmit={handleBudgetImport}>
            <header className="ng-dialog__header"><div><span className="eyebrow">Financials</span><h3 id="budget-import-title">Import cost report</h3><p className="ng-dialog__description">Choose a file, preview its matches, then select the Divisions and values to update.</p></div><button type="button" className="icon-button" onClick={() => setIsBudgetImportOpen(false)} aria-label="Close cost report import">×</button></header>
            <div className="financial-export-section"><label><span>Cost report (CSV, TSV, text, or PDF)</span><input type="file" accept=".csv,.tsv,.txt,.pdf,application/pdf" onChange={(event) => previewBudgetImport(event.target.files?.[0] || null)} disabled={budgetImport.isImporting || budgetImport.isParsing} /></label>{budgetImport.isParsing ? <p className="muted-copy">Reading the report…</p> : null}</div>
            {budgetImport.preview ? <>
              <div className="financial-export-section"><div className="financial-export-section__heading"><strong>Report detail</strong></div><div className="financial-export-options"><label><input type="radio" name="import-granularity" checked={budgetImport.granularity === 'top'} onChange={() => setBudgetImport((current) => ({ ...current, granularity: 'top' }))} /> Top-level Divisions only</label><label><input type="radio" name="import-granularity" checked={budgetImport.granularity === 'all'} onChange={() => setBudgetImport((current) => ({ ...current, granularity: 'all' }))} /> Divisions and sub-divisions</label></div></div>
              <div className="financial-export-section"><div className="financial-export-section__heading"><strong>Select Divisions and lines</strong><div className="financial-export-quick-actions"><button type="button" className="text-button" onClick={() => setBudgetImport((current) => ({ ...current, selectedCodes: importVisibleRows.filter((row) => row.matches.length === 1).map((row) => row.code) }))}>Select all matches</button><button type="button" className="text-button" onClick={() => setBudgetImport((current) => ({ ...current, selectedCodes: [] }))}>Clear</button></div></div><div className="financial-export-divisions">{importDivisions.map((division) => {
                const rows = importVisibleRows.filter((row) => row.division === division && row.matches.length === 1);
                return <label key={division}><input type="checkbox" disabled={!rows.length} checked={Boolean(rows.length) && rows.every((row) => budgetImport.selectedCodes.includes(row.code))} onChange={(event) => setBudgetImport((current) => ({ ...current, selectedCodes: event.target.checked ? [...new Set([...current.selectedCodes, ...rows.map((row) => row.code)])] : current.selectedCodes.filter((code) => !rows.some((row) => row.code === code)) }))} /><span><strong>Division {division}</strong><small>{rows.length} matching lines</small></span></label>;
              })}</div><div className="financial-setup-lines">{importVisibleRows.map((row) => <label key={row.code}><input type="checkbox" disabled={row.matches.length !== 1} checked={budgetImport.selectedCodes.includes(row.code)} onChange={(event) => setBudgetImport((current) => ({ ...current, selectedCodes: event.target.checked ? [...current.selectedCodes, row.code] : current.selectedCodes.filter((code) => code !== row.code) }))} /><span><strong>{row.rawCode}</strong> · {row.matches.length === 1 ? financialLineDescription(row.matches[0]) : row.matches.length ? 'Ambiguous match — review manually' : 'No matching job line'}<small>Estimate {row.estimate == null ? '—' : formatMoney(row.estimate)} · Actual {row.actual == null ? '—' : formatMoney(row.actual)} · Revenue {row.revenue == null ? '—' : formatMoney(row.revenue)}</small></span></label>)}</div></div>
              <div className="financial-export-section"><strong>Values to import</strong><div className="financial-export-options">{[['estimate', 'Estimated Costs / Original Budget'], ['actual', 'Actual Costs'], ['revenue', 'Revenue (preview only)']].map(([field, label]) => <label key={field}><input type="checkbox" checked={budgetImport.fields[field]} onChange={(event) => setBudgetImport((current) => ({ ...current, fields: { ...current.fields, [field]: event.target.checked } }))} />{label}</label>)}</div>{budgetImport.fields.revenue ? <p className="muted-copy">Revenue is displayed for review but will not write to Billing/SOV in this import.</p> : null}{budgetImport.fields.estimate ? <label><span>Reason for Original Budget updates</span><input value={budgetImport.reason} onChange={(event) => setBudgetImport((current) => ({ ...current, reason: event.target.value }))} placeholder="Required when importing estimates" /></label> : null}</div>
              <p className="muted-copy">{budgetImport.selectedCodes.filter((code) => importVisibleRows.some((row) => row.code === code && row.matches.length === 1)).length} matched lines selected. Unmatched and ambiguous lines are never changed. The original report will be saved in Job Documents under Cost Reports before the financial batch is applied.</p>
            </> : null}
            {budgetImport.error ? <StatePanel tone="danger" title="Import not ready" description={budgetImport.error.message} compact /> : null}
            {budgetImport.success ? <StatePanel tone="success" title="Financial values updated" description={budgetImport.success} compact /> : null}
            <footer className="ng-dialog__actions"><button type="button" className="ng-dialog__button" onClick={() => setIsBudgetImportOpen(false)} disabled={budgetImport.isImporting}>Close</button><button type="submit" className="ng-dialog__button ng-dialog__button--primary" disabled={!budgetImport.preview || budgetImport.isImporting || budgetImport.isParsing || !budgetImport.selectedCodes.length}>{budgetImport.isImporting ? 'Importing…' : 'Import selected values'}</button></footer>
          </form></div> : null}
          {budgetGroups.length > 1 ? (
            <div className="job-financials-quick-actions">
              <button type="button" className="secondary-button" onClick={() => setCollapsedBudgetDivisions(Object.fromEntries(budgetGroups.map(([key]) => [key, false])))}>Expand All</button>
              <button type="button" className="secondary-button" onClick={() => setCollapsedBudgetDivisions(Object.fromEntries(budgetGroups.map(([key]) => [key, true])))}>Collapse All</button>
            </div>
          ) : null}

          {budgetGroups.map(([division, group]) => {
            const rows = group.rows;
            const linkedDivision = group.projectDivision;
            const namingLine = rows.find(row=>row.project_division_id===group.projectDivisionId);
            const isCollapsed = collapsedBudgetDivisions[division] !== false;
            const unassignedDivisionChangeOrders = group.projectDivisionId
              ? approvedChangeOrderCostByProjectDivisionId.get(group.projectDivisionId) || 0
              : 0;
            const divisionOriginalBudget = sumField(rows, 'budget_amount');
            const divisionApprovedChangeOrders = rows.reduce((total, row) => total + budgetLineChangeOrderAmount(row), 0)
              + unassignedDivisionChangeOrders;
            const divisionTotalBudget = rows.reduce((total, row) => total + budgetLineRevisedBudget(row), 0) + unassignedDivisionChangeOrders;
            const divisionOverrideCount = rows.filter(hasCurrentBudgetOverride).length;
            const divisionActualCosts = sumField(rows, 'actual_cost_amount');
            const divisionFinalForecast = rows.reduce((total, row) => total + forecastFinal(row), 0);
            const divisionRemainingBudget = signedBudgetBalance(divisionTotalBudget, divisionActualCosts);
            const divisionForecastedRemainingBudget = divisionTotalBudget - divisionFinalForecast;
            return (
              <FinancialDivisionSection expanded={!isCollapsed} key={division}>
                <div className="job-budget-division__header">
                  <button type="button" className="job-budget-division__toggle" aria-expanded={!isCollapsed} onClick={() => setCollapsedBudgetDivisions((current) => ({ ...current, [division]: !isCollapsed }))}>
                  <span className="job-budget-division__title">
                    <span>{isCollapsed ? '▸' : '▾'} {group.label}</span>
                    <small>{rows.length} line{rows.length === 1 ? '' : 's'}</small>
                  </span>
                  <span className="job-budget-division__metrics">
                    <span>
                      <small>Current budget{divisionOverrideCount ? ' (includes overrides)' : ''}</small>
                      <strong>{formatMoney(divisionTotalBudget)}</strong>
                    </span>
                    <span>
                      <small>Original</small>
                      <strong>{formatMoney(divisionOriginalBudget)}</strong>
                    </span>
                    <span>
                      <small>Approved CO</small>
                      <strong>{formatMoney(divisionApprovedChangeOrders)}</strong>
                    </span>
                    <span>
                      <small>Actual costs</small>
                      <strong>{formatMoney(divisionActualCosts)}</strong>
                    </span>
                    <span className={budgetBalanceClass(divisionRemainingBudget)}>
                      <small>Remaining Budget</small>
                      <strong>{formatMoney(divisionRemainingBudget)}</strong>
                    </span>
                    <span className={budgetBalanceClass(divisionForecastedRemainingBudget)}>
                      <small>Forecasted Remaining Budget</small>
                      <strong>{formatMoney(divisionForecastedRemainingBudget)}</strong>
                    </span>
                  </span>
                  </button>
                  {linkedDivision?._financialName ? <FinancialNameOverride key={`${selectedJob.id}:${isEditingDivisionNames}`} line={namingLine} division={linkedDivision} canPropose={Boolean(namingLine) && isEditingDivisionNames && !budgetForm.id && !isAddingBudgetLine} canApprove={canApproveSelectedBudget} onEditorState={handleDivisionNameEditorState} onSaved={()=>{jobBudget.reload();jobRevenue.reload();}}/> : null}
                  {canProposeSelectedBudget ? (
                    <button
                      type="button"
                      className="secondary-button job-budget-division__add-line"
                      onClick={() => startBudgetAdd(group)}
                      title={group.disabledReason || (group.action==='choose'?'Choose a division for this financial line':undefined)}
                      disabled={group.action==='blocked' || isAddingBudgetLine || budgetForm.isSaving || Boolean(budgetForm.id)}
                    >
                      <Plus aria-hidden="true" /> Add Line
                    </button>
                  ) : null}
                </div>
                {!isCollapsed ? <DataTable
                  columns={budgetColumns}
                  rows={rows}
                  getRowKey={(row) => row.id}
                  permissions={permissions}
                  isLoading={jobBudget.isLoading}
                  error={jobBudget.error}
                  rowClassName={(row) => `job-budget-health-row--${classifyBudgetHealth(budgetLineRevisedBudget(row), row.actual_cost_amount, { signedRemaining: true }).state}`}
                  dense
                  minWidth="1920px"
                  emptyTitle="No financial lines for this division"
                  emptyDescription="Add a financial line to begin this division's budget."
                /> : null}
              </FinancialDivisionSection>
            );
          })}

          {canProposeSelectedBudget ? (
            <>

              {canApproveSelectedBudget && isBudgetBulkInputOpen ? <form className="job-financials-compact-form" onSubmit={handleBudgetBulkInput}>
                <Toolbar
                  eyebrow="Setup"
                  title="Bulk financial input"
                  description="Paste multiple new or edited financial lines and approve the entire batch with one shared note. Completion Forecast defaults to Original Estimate when omitted."
                />
                <div className="job-financials-form__grid">
                  <label className="job-financials-form__full">
                    <span>Budget rows</span>
                    <textarea
                      className="job-financials-bulk-input"
                      value={budgetBulkInput.text}
                      onChange={(event) => setBudgetBulkInput((current) => ({ ...current, text: event.target.value, error: null, success: '' }))}
                      disabled={budgetBulkInput.isSaving}
                      placeholder={'category,cost_code,description,original,changes,actual,committed,monthly_forecast,completion_forecast,sov,note\nmaterial,16.100,Rough-in material,12500,0,0,0,0,12500,12500,Initial setup'}
                    />
                  </label>
                  <label className="job-financials-form__wide">
                    <span>Batch reason (for protected changes)</span>
                    <input
                      type="text"
                      value={budgetBulkInput.reason}
                      onChange={(event) => setBudgetBulkInput((current) => ({ ...current, reason: event.target.value, error: null, success: '' }))}
                      disabled={budgetBulkInput.isSaving}
                      placeholder="Shared reason, or supply a Reason column on affected rows"
                    />
                  </label>
                </div>
                {budgetBulkInput.error ? (
                  <StatePanel tone="danger" eyebrow="Bulk Input Failed" title="Financial lines were not saved" description={budgetBulkInput.error.message || 'Unexpected bulk input error.'} compact />
                ) : null}
                {budgetBulkInput.success ? (
                  <StatePanel tone="success" eyebrow="Bulk Input Saved" title="Financial lines saved" description={budgetBulkInput.success} compact />
                ) : null}
                <div className="job-financials-form__actions">
                  <button type="submit" className="primary-button" disabled={budgetBulkInput.isSaving || !budgetBulkInput.text.trim() || jobBudget.isLoading}>
                    {budgetBulkInput.isSaving ? 'Saving...' : 'Save Bulk Input'}
                  </button>
                </div>
              </form> : null}

              <form id="job-financial-line-form" className="job-financials-form job-financials-form--legacy" onSubmit={handleBudgetSave}>
                <Toolbar
                  eyebrow={budgetForm.id ? 'Edit' : 'Add'}
                  title={budgetForm.id ? 'Edit financial line' : 'Add financial line'}
              description="Add a line here. Edit existing lines directly in the table."
                  actions={budgetForm.id ? (
                    <button type="button" className="secondary-button" onClick={resetBudgetForm} disabled={budgetForm.isSaving}>
                      Cancel Edit
                    </button>
                  ) : null}
                />
                <div className="job-financials-form__grid">
                  <label>
                    <span>Category</span>
                    <select
                      value={budgetForm.category}
                      onChange={(event) => setBudgetForm((current) => ({ ...current, category: event.target.value, error: null, success: '' }))}
                      disabled={budgetForm.isSaving}
                    >
                      {BUDGET_CATEGORY_OPTIONS.map((category) => (
                        <option key={category} value={category}>{formatBudgetCategory(category)}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Cost code</span>
                    <input
                      type="text"
                      value={budgetForm.cost_code}
                      onChange={(event) => setBudgetForm((current) => ({ ...current, cost_code: event.target.value, error: null, success: '' }))}
                      disabled={budgetForm.isSaving}
                    />
                  </label>
                  <label className="job-financials-form__wide">
                    <span>Description</span>
                    <input
                      type="text"
                      value={budgetForm.description}
                      onChange={(event) => setBudgetForm((current) => ({ ...current, description: event.target.value, error: null, success: '' }))}
                      placeholder="Electrical labor, fixtures, OH&P..."
                      disabled={budgetForm.isSaving}
                    />
                  </label>
                  <label>
                    <span>Original Estimate</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={budgetForm.budget_amount}
                      onChange={(event) => setBudgetForm((current) => ({
                        ...current,
                        budget_amount: event.target.value,
                        forecast_final_amount: current.forecast_final_overridden ? current.forecast_final_amount : event.target.value,
                        error: null,
                        success: '',
                      }))}
                      disabled={budgetForm.isSaving}
                    />
                  </label>
                  <label>
                    <span>Changes</span>
                    <input type="number" min="0" step="0.01" value={budgetForm.budget_change_amount} onChange={(event) => setBudgetForm((current) => ({ ...current, budget_change_amount: event.target.value, error: null, success: '' }))} disabled={budgetForm.isSaving} />
                  </label>
                  <label>
                    <span>Actual Costs</span>
                    <input type="number" min="0" step="0.01" value={budgetForm.actual_cost_amount} onChange={(event) => setBudgetForm((current) => ({ ...current, actual_cost_amount: event.target.value, error: null, success: '' }))} disabled={budgetForm.isSaving} />
                  </label>
                  <label>
                    <span>Committed Costs</span>
                    <input type="number" min="0" step="0.01" value={budgetForm.committed_cost_amount} onChange={(event) => setBudgetForm((current) => ({ ...current, committed_cost_amount: event.target.value, error: null, success: '' }))} disabled={budgetForm.isSaving} />
                  </label>
                  <label>
                    <span>Monthly Forecast</span>
                    <input type="number" min="0" step="0.01" value={budgetForm.forecast_to_complete_amount} onChange={(event) => setBudgetForm((current) => ({ ...current, forecast_to_complete_amount: event.target.value, error: null, success: '' }))} disabled={budgetForm.isSaving} />
                  </label>
                  <label>
                    <span>Completion Forecast</span>
                    <input type="number" min="0" step="0.01" value={budgetForm.forecast_final_amount} onChange={(event) => setBudgetForm((current) => ({ ...current, forecast_final_amount: event.target.value, forecast_final_overridden: true, error: null, success: '' }))} disabled={budgetForm.isSaving} />
                  </label>
                  <label className="job-financials-form__wide">
                    <span>Notes</span>
                    <input
                      type="text"
                      value={budgetForm.note}
                      onChange={(event) => setBudgetForm((current) => ({ ...current, note: event.target.value, error: null, success: '' }))}
                      placeholder="Optional note"
                      disabled={budgetForm.isSaving}
                    />
                  </label>
                  <label className="job-financials-form__wide">
                    <span>Change reason</span>
                    <input
                      type="text"
                      value={budgetForm.change_reason}
                      onChange={(event) => setBudgetForm((current) => ({ ...current, change_reason: event.target.value, error: null, success: '' }))}
                      placeholder="Required for original budget, cost code, description, or category edits"
                      disabled={budgetForm.isSaving}
                    />
                  </label>
                </div>
                {budgetForm.error ? (
                  <StatePanel tone="danger" eyebrow="Financial Save Failed" title="Line was not saved" description={budgetForm.error.message || 'Unexpected financials error.'} compact />
                ) : null}
                {budgetForm.success ? (
                  <StatePanel tone="success" eyebrow="Saved" title="Financial line saved" description={budgetForm.success} compact />
                ) : null}
                <div className="job-financials-form__actions">
                  <button type="submit" className="primary-button" disabled={budgetForm.isSaving || !budgetForm.description.trim()}>
                    <Plus aria-hidden="true" /> {budgetForm.isSaving ? 'Saving...' : budgetForm.id ? 'Save Financial Line' : 'Add Financial Line'}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <StatePanel
              tone="neutral"
              eyebrow="Read Only"
              title="Financial writes require selected-job budget approval permission"
              description="You can view financial lines when allowed by financial permissions. Adding budget lines follows level, division, and budget approval scope."
              compact
            />
          )}
        </>
      );
    }

    if (activeTab === 'schedule') {
      const ganttRows = jobSchedule.items.map((item) => {
        const plannedStart = parseDateOnly(schedulePlannedStart(item));
        const plannedFinish = parseDateOnly(schedulePlannedFinish(item));
        const actualStart = parseDateOnly(scheduleActualStart(item));
        const actualFinish = parseDateOnly(scheduleActualFinish(item));
        return {
          item,
          plannedStart,
          plannedFinish: plannedFinish || plannedStart,
          actualStart,
          actualFinish: actualFinish || actualStart,
        };
      });
      const savedScheduleRows = jobSchedule.items.map((item, index) => ({
        ...item,
        display_order: index + 1,
      }));
      const scheduleRows = isAddingScheduleItem
        ? [{ ...scheduleForm, id: '__new_schedule_item__', display_order: scheduleForm.sort_order || nextScheduleDisplayOrder(), isNew: true }, ...savedScheduleRows]
        : savedScheduleRows;
      const ganttDates = ganttRows.flatMap((row) => [
        row.plannedStart,
        row.plannedFinish,
        row.actualStart,
        row.actualFinish,
      ]).filter(Boolean);
      const ganttStart = ganttDates.length ? new Date(Math.min(...ganttDates.map((date) => date.getTime()))) : null;
      const ganttEnd = ganttDates.length ? new Date(Math.max(...ganttDates.map((date) => date.getTime()))) : null;
      const ganttTotalDays = ganttStart && ganttEnd ? Math.max(1, daysBetween(ganttStart, ganttEnd) + 1) : 1;
      const ganttTicks = ganttStart
        ? Array.from({ length: Math.min(ganttTotalDays, 16) }, (_, index) => {
          const offset = Math.round((index / Math.max(1, Math.min(ganttTotalDays, 16) - 1)) * (ganttTotalDays - 1));
          return addDays(ganttStart, offset);
        })
        : [];
      const barStyle = (start, end) => {
        if (!ganttStart || !start) return null;
        const safeEnd = end || start;
        const left = (daysBetween(ganttStart, start) / ganttTotalDays) * 100;
        const width = Math.max(2, ((daysBetween(start, safeEnd) + 1) / ganttTotalDays) * 100);
        return {
          left: `${Math.max(0, left)}%`,
          width: `${Math.min(100 - Math.max(0, left), width)}%`,
        };
      };
      const updateInlineScheduleField = (field, value) => setScheduleForm((current) => ({ ...current, [field]: value, error: null, success: '' }));
      const scheduleColumns = [
        ...JOB_SCHEDULE_COLUMNS.map((column) => ({
          ...column,
          render: (row) => {
            if (!row.isNew) return column.render ? column.render(row) : row[column.key] ?? '-';
            const disabled = scheduleForm.isSaving;
            switch (column.key) {
              case 'display_order': return <input className="job-financials-table-input" type="number" min="1" value={scheduleForm.sort_order} onChange={(event) => updateInlineScheduleField('sort_order', event.target.value)} disabled={disabled} />;
              case 'title': return <input className="job-financials-table-input" value={scheduleForm.title} placeholder="Milestone or task" onChange={(event) => updateInlineScheduleField('title', event.target.value)} disabled={disabled} />;
              case 'status': return <select className="job-financials-table-input" value={scheduleForm.status} onChange={(event) => updateInlineScheduleField('status', event.target.value)} disabled={disabled}>{SCHEDULE_STATUS_OPTIONS.map((status) => <option key={status} value={status}>{formatScheduleStatus(status)}</option>)}</select>;
              case 'initial_start_date': return <input className="job-financials-table-input" type="date" value={scheduleForm.initial_start_date} onChange={(event) => updateInlineScheduleField('initial_start_date', event.target.value)} disabled={disabled} />;
              case 'actual_start_date': return <input className="job-financials-table-input" type="date" value={scheduleForm.actual_start_date} onChange={(event) => updateInlineScheduleField('actual_start_date', event.target.value)} disabled={disabled} />;
              case 'initial_completion_date': return <input className="job-financials-table-input" type="date" value={scheduleForm.initial_completion_date} onChange={(event) => updateInlineScheduleField('initial_completion_date', event.target.value)} disabled={disabled} />;
              case 'actual_completion_date': return <input className="job-financials-table-input" type="date" value={scheduleForm.actual_completion_date} onChange={(event) => updateInlineScheduleField('actual_completion_date', event.target.value)} disabled={disabled} />;
              case 'duration_days': return <input className="job-financials-table-input" type="number" min="0" step="1" value={scheduleForm.duration_days} onChange={(event) => updateInlineScheduleField('duration_days', event.target.value)} disabled={disabled} />;
              case 'timing': return '—';
              case 'dependencies': return <input className="job-financials-table-input" value={scheduleForm.dependencies} onChange={(event) => updateInlineScheduleField('dependencies', event.target.value)} disabled={disabled} />;
              case 'description': return <input className="job-financials-table-input" value={scheduleForm.description} onChange={(event) => updateInlineScheduleField('description', event.target.value)} disabled={disabled} />;
              case 'note': return <input className="job-financials-table-input" value={scheduleForm.note} onChange={(event) => updateInlineScheduleField('note', event.target.value)} disabled={disabled} />;
              default: return '—';
            }
          },
        })),
        {
          key: 'actions',
          header: 'Actions',
          render: (row) => {
            if (!canManageSelectedJob) return 'Read only';
            if (row.isNew) {
              return (
                <div className="job-schedule-actions">
                  <button type="button" className="primary-button" onClick={handleScheduleSave} disabled={scheduleForm.isSaving || !scheduleForm.title.trim()}>
                    {scheduleForm.isSaving ? 'Saving...' : 'Save'}
                  </button>
                  <button type="button" className="secondary-button" onClick={resetScheduleForm} disabled={scheduleForm.isSaving}>Cancel</button>
                </div>
              );
            }
            const isBusy = scheduleAction.id === row.id;
            const currentIndex = jobSchedule.items.findIndex((item) => item.id === row.id);
            return (
              <div className="job-schedule-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => handleScheduleMove(row, 'up')}
                  disabled={isBusy || currentIndex <= 0}
                  title="Move up"
                >
                  <ArrowUp aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => handleScheduleMove(row, 'down')}
                  disabled={isBusy || currentIndex === jobSchedule.items.length - 1}
                  title="Move down"
                >
                  <ArrowDown aria-hidden="true" />
                </button>
                <button type="button" className="secondary-button" onClick={() => startScheduleEdit(row)} disabled={isBusy}>
                  Edit
                </button>
                <button type="button" className="secondary-button secondary-button--danger" onClick={() => handleScheduleArchive(row)} disabled={isBusy}>
                  {isBusy && scheduleAction.action === 'archive' ? 'Archiving...' : 'Archive'}
                </button>
              </div>
            );
          },
        },
      ];

      return (
        <>
          <div className="job-schedule-print-actions">
            {canManageSelectedJob ? <button type="button" className="primary-button" onClick={startScheduleAdd} disabled={isAddingScheduleItem || scheduleForm.isSaving}><Plus aria-hidden="true" /> Add Schedule Item</button> : null}
            <button type="button" className="secondary-button" onClick={() => handleSchedulePrint('list')}>Print List</button>
            <button type="button" className="secondary-button" onClick={() => handleSchedulePrint('graph')}>Print Graph</button>
            <button type="button" className="secondary-button" onClick={() => handleSchedulePrint('both')}>Print Both</button>
          </div>

          <div className="job-schedule-print-list">
            <DataTable
              columns={scheduleColumns}
              rows={scheduleRows}
              getRowKey={(row) => row.id}
              permissions={permissions}
              isLoading={jobSchedule.isLoading}
              error={jobSchedule.error}
              dense
              minWidth="1480px"
              emptyTitle="No schedule items for this job"
              emptyDescription="Add a milestone or task to begin the schedule."
            />
          </div>
          <section className="job-schedule-gantt job-schedule-print-graph" aria-label="Schedule Gantt graph">
            <Toolbar
              eyebrow="Graph"
              title="Schedule Gantt"
              description="Planned bars use initial dates. Actual bars use actual dates when recorded."
            />
            {ganttRows.some((row) => row.plannedStart || row.actualStart) ? (
              <div className="job-schedule-gantt__surface">
                <div className="job-schedule-gantt__axis">
                  <span />
                  <div className="job-schedule-gantt__ticks">
                    {ganttTicks.map((tick) => (
                      <span key={tick.toISOString()}>{formatDate(toDateOnlyString(tick))}</span>
                    ))}
                  </div>
                </div>
                {ganttRows.map((row) => {
                  const plannedStyle = barStyle(row.plannedStart, row.plannedFinish);
                  const actualStyle = barStyle(row.actualStart, row.actualFinish);
                  return (
                    <div key={row.item.id} className="job-schedule-gantt__row">
                      <div className="job-schedule-gantt__label">
                        <strong>{row.item.title || 'Untitled schedule item'}</strong>
                        <span>{row.item.dependencies || 'No dependencies'}</span>
                      </div>
                      <div className="job-schedule-gantt__track">
                        {plannedStyle ? (
                          <span className="job-schedule-gantt__bar job-schedule-gantt__bar--planned" style={plannedStyle}>
                            Initial
                          </span>
                        ) : null}
                        {actualStyle ? (
                          <span className="job-schedule-gantt__bar job-schedule-gantt__bar--actual" style={actualStyle}>
                            Actual
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <StatePanel
                tone="neutral"
                eyebrow="No Dates"
                title="Add start or completion dates to render the Gantt graph"
                description="The graph appears once at least one schedule row has an initial or actual date."
                compact
              />
            )}
          </section>
          {scheduleAction.error ? (
            <StatePanel
              tone="danger"
              eyebrow="Schedule Action Failed"
              title="Could not update this schedule item"
              description={scheduleAction.error.message || 'Unexpected schedule action error.'}
              compact
            />
          ) : null}

          {canManageSelectedJob && scheduleForm.id ? (
            <form className="job-schedule-form" onSubmit={handleScheduleSave}>
              <Toolbar
                eyebrow={scheduleForm.id ? 'Edit' : 'Add'}
                title={scheduleForm.id ? 'Edit schedule item' : 'Add schedule item'}
                description="Track key milestones, tasks, dates, and dependencies."
                actions={scheduleForm.id ? (
                  <button type="button" className="secondary-button" onClick={resetScheduleForm} disabled={scheduleForm.isSaving}>
                    Cancel Edit
                  </button>
                ) : null}
              />
              <div className="job-schedule-form__grid">
                <label className="job-schedule-form__wide">
                  <span>Title</span>
                  <input
                    type="text"
                    value={scheduleForm.title}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, title: event.target.value, error: null, success: '' }))}
                    placeholder="Rough-in, inspection, trim-out..."
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label>
                  <span>Status</span>
                  <select
                    value={scheduleForm.status}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, status: event.target.value, error: null, success: '' }))}
                    disabled={scheduleForm.isSaving}
                  >
                    {SCHEDULE_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>{formatScheduleStatus(status)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Duration days</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={scheduleForm.duration_days}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, duration_days: event.target.value, error: null, success: '' }))}
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label>
                  <span>Sort order</span>
                  <input
                    type="number"
                    step="1"
                    value={scheduleForm.sort_order}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, sort_order: event.target.value, error: null, success: '' }))}
                    placeholder={String(nextScheduleDisplayOrder())}
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label className="job-schedule-form__wide">
                  <span>Initial start</span>
                  <input
                    type="date"
                    value={scheduleForm.initial_start_date}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, initial_start_date: event.target.value, error: null, success: '' }))}
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label className="job-schedule-form__wide">
                  <span>Actual start</span>
                  <input
                    type="date"
                    value={scheduleForm.actual_start_date}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, actual_start_date: event.target.value, error: null, success: '' }))}
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label className="job-schedule-form__wide">
                  <span>Initial completion</span>
                  <input
                    type="date"
                    value={scheduleForm.initial_completion_date}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, initial_completion_date: event.target.value, error: null, success: '' }))}
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label className="job-schedule-form__wide">
                  <span>Actual completion</span>
                  <input
                    type="date"
                    value={scheduleForm.actual_completion_date}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, actual_completion_date: event.target.value, error: null, success: '' }))}
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label className="job-schedule-form__wide">
                  <span>Dependencies</span>
                  <input
                    type="text"
                    value={scheduleForm.dependencies}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, dependencies: event.target.value, error: null, success: '' }))}
                    placeholder="Predecessor IDs, notes, or external dependencies"
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label className="job-schedule-form__wide">
                  <span>Description</span>
                  <input
                    type="text"
                    value={scheduleForm.description}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, description: event.target.value, error: null, success: '' }))}
                    placeholder="Optional short description"
                    disabled={scheduleForm.isSaving}
                  />
                </label>
                <label className="job-schedule-form__wide">
                  <span>Notes</span>
                  <input
                    type="text"
                    value={scheduleForm.note}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, note: event.target.value, error: null, success: '' }))}
                    placeholder="Optional schedule note"
                    disabled={scheduleForm.isSaving}
                  />
                </label>
              </div>
              {scheduleForm.error ? (
                <StatePanel tone="danger" eyebrow="Schedule Save Failed" title="Item was not saved" description={scheduleForm.error.message || 'Unexpected schedule error.'} compact />
              ) : null}
              {scheduleForm.success ? (
                <StatePanel tone="success" eyebrow="Saved" title="Schedule item saved" description={scheduleForm.success} compact />
              ) : null}
              <div className="job-schedule-form__actions">
                <button type="submit" className="primary-button" disabled={scheduleForm.isSaving || !scheduleForm.title.trim()}>
                  <Plus aria-hidden="true" /> {scheduleForm.isSaving ? 'Saving...' : scheduleForm.id ? 'Save Schedule Item' : 'Add Schedule Item'}
                </button>
              </div>
            </form>
          ) : (
            <StatePanel
              tone="neutral"
              eyebrow="Read Only"
              title="Schedule writes require selected-job management permission"
              description="You can view schedule items for this job, but cannot change them."
              compact
            />
          )}
        </>
      );
    }

    if (activeTab === 'history') {
      return (
        <>
          <Toolbar descriptionIsDiagnostic
            eyebrow="Audit"
            title="Job History"
            description="Read-only audit entries for this job and its job-owned sections."
            actions={(
              <button type="button" className="secondary-button" onClick={jobHistory.reload} disabled={jobHistory.isLoading}>
                <History aria-hidden="true" /> Refresh History
              </button>
            )}
          />

          <DataTable
            columns={JOB_HISTORY_COLUMNS}
            rows={jobHistory.rows}
            getRowKey={(row) => row.id}
            permissions={permissions}
            isLoading={jobHistory.isLoading}
            error={jobHistory.error}
            dense
            minWidth="980px"
            emptyTitle="No job history yet"
            emptyDescription="Job, Buyout, Financials, Documents, and Schedule changes will appear here after they are recorded."
          />
        </>
      );
    }

    if (activeTab !== 'overview') {
      const reserved = RESERVED_TABS[activeTab] ?? RESERVED_TABS.materials;
      return (
        <StatePanel
          eyebrow={reserved.eyebrow}
          title={reserved.title}
          description={reserved.description}
          tone={activeTab === 'financials' ? 'warning' : 'neutral'}
        />
      );
    }

    return (
      <section className="jobs-overview-grid">
        <StatePanel
          eyebrow="Job Summary"
          title={selectedJob.description || 'No description recorded'}
          description={buildAddress(selectedJob)}
          tone="neutral"
          compact
        />
        <StatePanel
          eyebrow="Closeout Readiness"
          title={closeoutReadiness.isLoading ? 'Reviewing job readiness…' : closeoutReadiness.hasError ? 'Some readiness checks could not be loaded' : 'Review before completing this job'}
          description={closeoutReadiness.isLoading
            ? 'Checking current job documents, buyout, change orders, and schedule items.'
            : closeoutReadiness.hasError
              ? 'Open the relevant job tabs to review unavailable items. Contract adjustment requirements are enforced before completion.'
              : 'General readiness checks are advisory. Required contract adjustment documents and decisions are enforced separately below.'}
          tone={closeoutReadiness.hasError ? 'warning' : closeoutReadiness.openBuyouts || closeoutReadiness.proposedChangeOrders || closeoutReadiness.unfinishedScheduleItems || !closeoutReadiness.hasDocuments ? 'warning' : 'success'}
          compact
        >
          {!closeoutReadiness.isLoading && !closeoutReadiness.hasError ? (
            <div className="module-fact-grid jobs-closeout-readiness">
              <SummaryCard label="Documents" value={closeoutReadiness.hasDocuments ? 'Ready' : 'Review'} detail={closeoutReadiness.hasDocuments ? 'At least one job document is attached' : 'No active job documents found'} tone={closeoutReadiness.hasDocuments ? 'good' : 'warn'} />
              <SummaryCard label="Open Buyout" value={closeoutReadiness.openBuyouts} detail="Not received or cancelled" tone={closeoutReadiness.openBuyouts ? 'warn' : 'good'} />
              <SummaryCard label="Unresolved adjustments" value={closeoutReadiness.proposedChangeOrders} detail="Potential or submitted" tone={closeoutReadiness.proposedChangeOrders ? 'warn' : 'good'} />
              <SummaryCard label="Schedule Items" value={closeoutReadiness.unfinishedScheduleItems} detail="Not marked complete" tone={closeoutReadiness.unfinishedScheduleItems ? 'warn' : 'good'} />
            </div>
          ) : null}
        </StatePanel>
        <ContractCloseoutReadiness key={selectedJob.id} jobId={selectedJob.id} onOpen={canViewFinancials ? () => setActiveTab('change_orders') : null} />
      </section>
    );
  }

  if (location.pathname.replace(/\/$/,'')!=='/jobs' && (!recordRoute || !selectedJob || selectedJob.job_type==='service_call' || !recordRoute.tab || (recordRoute.financialSection && !financialsVersionEnabled) || !visibleTabs.some(tab=>tab.key===recordRoute.tab))) {
    const loading=directory.isLoading;
    return <StatePanel tone={loading?'neutral':'warning'} title={loading?'Loading job…':'Job page unavailable'}
      description={loading?'Checking the job directory.':'This job or section could not be opened with your current access.'}
      actions={<button type="button" className="secondary-button" onClick={returnToJobList}>Back to Jobs</button>} compact />;
  }

  if (guidedChangeOrder !== undefined && selectedJob) {
    return <GuidedChangeOrder
      key={guidedChangeOrder?.id || selectedJob.id}
      job={selectedJob}
      initialOrder={guidedChangeOrder}
      budgetLines={jobBudget.lines}
      permissions={permissions}
      onClose={() => setGuidedChangeOrder(undefined)}
      onChanged={() => jobChangeOrders.reload()}
      onOpenDraft={(draft) => { setGuidedChangeOrder(undefined); setChangeOrderWorkspaceOrder(draft); jobChangeOrders.reload(); }}
    />;
  }

  if (changeOrderWorkspaceOrder !== undefined && selectedJob) {
    return (
      <ChangeOrderWorkspace
        job={selectedJob}
        initialOrder={changeOrderWorkspaceOrder}
        budgetLines={jobBudget.lines}
        permissions={permissions}
        onClose={() => setChangeOrderWorkspaceOrder(undefined)}
        onChanged={() => {
          jobChangeOrders.reload();
          jobChangeOrderPostings.reload();
          jobBudget.reload();
          jobDocuments.reload();
        }}
      />
    );
  }

  if ((directoryType === 'service_calls' && !selectedJob) || (selectedJob?.job_type === 'service_call' && activeTab === 'overview')) {
    return <ServiceCallsWorkspace
      key={location.key}
      permissions={permissions}
      initialJobId={selectedJob?.id || null}
      initialDirectoryView={location.state?.serviceCallView}
      initialTab={location.state?.serviceCallTab}
      onJobs={() => { returnToJobList(); setDirectoryType('jobs'); }}
      onReturnList={() => { returnToJobList(); setDirectoryType('service_calls'); directory.reload(); }}
      onResources={(job, tab) => { selectJob(job); setActiveTab(tab); setDirectoryType('service_calls'); directory.reload(); }}
    />;
  }

  return (
    <>
      <WorkspaceHeader
        eyebrow="Workspace"
        title={buyoutWorkspaceMode ? (buyoutWorkspaceMode === 'edit' ? 'Edit Buyout' : 'Add Buyout') : mode === 'create' ? 'Create Job' : selectedJob ? jobLabel(selectedJob) : 'Jobs'}
        description={buyoutWorkspaceMode
          ? 'Complete the buyout item in a focused workspace, then return to the buyout list.'
          : mode === 'create'
          ? 'Create a new job in a focused workspace, then return to the Jobs directory when finished.'
          : selectedJob
          ? 'Use the tabs below to manage this job.'
          : directoryType === 'service_calls'
          ? 'Browse service calls separately from the primary Jobs directory.'
          : 'Browse and select a job to open its dedicated workspace.'}
        status={<span className="status-pill">{buyoutWorkspaceMode ? 'Buyout' : mode === 'create' ? 'Create Job' : selectedJob ? formatStatus(selectedJob.status) : `${directoryJobs.length} visible ${directoryType === 'service_calls' ? 'service call' : 'job'}${directoryJobs.length === 1 ? '' : 's'}`}</span>}
        actions={(
          <>
            {buyoutWorkspaceMode ? (
              <button type="button" className="secondary-button" onClick={returnToBuyoutList} disabled={buyoutForm.isSaving}>Back to Buyout</button>
            ) : mode === 'create' || mode === 'edit' ? (
              <button type="button" className="secondary-button" onClick={returnToJobList} disabled={jobForm.isSaving}>Back to Jobs</button>
            ) : selectedJob ? (
              <button type="button" className="secondary-button" disabled={showForecast||v2FinancialsDirty} onClick={returnToJobList}>Back to Jobs</button>
            ) : (
              <>
                <button type="button" className="secondary-button workspace-toggle" onClick={() => setIsPrimaryOpen(true)}>Page Menu</button>
                <button type="button" className="secondary-button" onClick={directory.reload} disabled={directory.isLoading}>Refresh</button>
                <button hidden={!canCreateJobs} type="button" className="primary-button" onClick={startJobCreate} disabled={!canCreateJobs}><Plus aria-hidden="true" /> Create Job</button>
              </>
            )}
          </>
        )}
      />

      <div className={`workspace-split jobs-workspace${isPrimaryCollapsed ? ' is-primary-collapsed' : ''}${isFocusedWorkspace ? ' jobs-workspace--record' : ''}`}>
        {isDirectoryMode ? <PrimarySidebar
          eyebrow="Job Views"
          title={directoryType === 'service_calls' ? 'Service Calls' : 'Jobs'}
          description={`Choose a view to find ${directoryType === 'service_calls' ? 'a service call' : 'a job'}.`}
          items={views}
          activeKey={activeView}
          onSelect={(key) => {
            setActiveView(key);
            setMode('browse');
            navigate(jobDirectorySectionUrl(key), { replace: true });
          }}
          collapsed={isPrimaryCollapsed}
          onToggleCollapse={() => setIsPrimaryCollapsed((current) => !current)}
          mobileOpen={isPrimaryOpen}
          onCloseMobile={() => setIsPrimaryOpen(false)}
        /> : null}

        <div className="workspace-surface">
          {isDirectoryMode ? <nav className="jobs-directory-tabs" aria-label="Job directory type" role="tablist">
            <button type="button" role="tab" aria-selected={directoryType === 'jobs'} className={directoryType === 'jobs' ? 'is-active' : ''} onClick={() => setDirectoryType('jobs')}>Jobs</button>
            <button type="button" role="tab" aria-selected={directoryType === 'service_calls'} className={directoryType === 'service_calls' ? 'is-active' : ''} onClick={() => setDirectoryType('service_calls')}>Service Calls</button>
          </nav> : null}
          {isDirectoryMode ? <article className="card workspace-card">
            <Toolbar
              eyebrow="Directory"
              title={jobDirectoryTitle(activeView, directoryType)}
              description={`Select ${directoryType === 'service_calls' ? 'a service call' : 'a job'} to open its workspace.`}
              search={(
                <label>
                  <span className="sr-only">Search jobs</span>
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={directoryType === 'service_calls' ? 'Search service calls...' : 'Search jobs...'}
                  />
                </label>
              )}
              actions={(
                <button type="button" className="secondary-button" onClick={() => setSearch('')} disabled={!search}>
                  Clear
                </button>
              )}
            />

            <DataTable
              columns={JOB_COLUMNS}
              rows={filteredJobs}
              getRowKey={(row) => row.id}
              permissions={permissions}
              isLoading={directory.isLoading}
              error={directory.error}
              onRowClick={selectJob}
              selectedRowKey={selectedJob?.id ?? null}
              dense
              minWidth="840px"
              emptyTitle={search ? `No ${directoryType === 'service_calls' ? 'service calls' : 'jobs'} matched this search` : `No ${directoryType === 'service_calls' ? 'service calls' : 'jobs'} are visible`}
              emptyDescription={search
                ? 'Try searching by job number, name, address, status, division, or service call number.'
                : 'No jobs are available in this view.'}
            />
          </article> : null}

          {isFocusedWorkspace ? <article className="card workspace-card">
            {buyoutWorkspaceMode ? renderActiveTab() : mode === 'create' || mode === 'edit' ? (
              (mode === 'create' ? canCreateJobs : canManageSelectedJob) ? (
                <form className="job-create-form" onSubmit={mode === 'create' ? handleJobCreate : handleJobUpdate}>
                  <Toolbar
                    eyebrow={mode === 'create' ? 'Create Mode' : 'Edit Mode'}
                    title={mode === 'create' ? 'Create job' : 'Edit job'}
                  description={mode === 'create'
                    ? 'Enter the job details below.'
                    : 'Update the job details below.'}
                    dense
                    actions={(
                      <button type="button" className="secondary-button" onClick={returnToJobList} disabled={jobForm.isSaving}>
                        Back to Jobs
                      </button>
                    )}
                  />
                  <div className="job-create-form__grid">
                    <label className="job-create-form__wide">
                      <span>Job name</span>
                      <input
                        type="text"
                        value={jobForm.name}
                        onChange={(event) => setJobForm((current) => ({ ...current, name: event.target.value, error: null, success: '' }))}
                        placeholder="Northgate HQ"
                        disabled={jobForm.isSaving}
                        required
                      />
                    </label>
                    <label>
                      <span>Job number</span>
                      <input
                        type="text"
                        value={jobForm.job_number}
                        placeholder={jobForm.job_type==='service_call' ? undefined : jobForm.address_line1.trim() || 'Defaults to Address Line 1'}
                        onChange={(event) => setJobForm((current) => ({ ...current, job_number: event.target.value, jobNumberAutofilled: false, error: null, success: '' }))}
                        placeholder="Optional"
                        disabled={jobForm.isSaving}
                      />
                    </label>
                    <label>
                      <span>Division</span>
                      {mode === 'create' ? (
                        <select value={jobForm.division} onChange={(event) => setJobForm((current) => ({ ...current, division: event.target.value, error: null, success: '' }))} disabled={jobForm.isSaving}>
                          {['Construction', 'Electrical', 'Admin'].map((division) => <option key={division} value={division}>{division}</option>)}
                        </select>
                      ) : mode === 'edit' && canReassignJobDivision ? (
                        <select value={jobForm.division} onChange={(event) => setJobForm((current) => ({ ...current, division: event.target.value, error: null, success: '' }))} disabled={jobForm.isSaving}>
                          {['Construction', 'Electrical', 'Admin'].map((division) => <option key={division} value={division}>{division}</option>)}
                        </select>
                      ) : <input type="text" value={selectedJob?.division || 'No division'} disabled readOnly />}
                    </label>
                    <label>
                      <span>Status</span>
                      <select
                        value={jobForm.status}
                        onChange={(event) => setJobForm((current) => ({ ...current, status: event.target.value, error: null, success: '' }))}
                        disabled={jobForm.isSaving}
                      >
                        {JOB_STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>{formatStatus(status)}</option>
                        ))}
                      </select>
                    </label>
                    {mode === 'edit' && canReassignJobDivision ? (
                      <fieldset className="job-create-form__wide">
                        <legend>Sub-divisions</legend>
                        <small>These divisions can view the job and edit it only when their users already have the relevant permission.</small>
                        <div className="job-sub-division-options">
                          {['Construction', 'Electrical', 'Admin'].filter((division) => division !== jobForm.division).map((division) => (
                            <label key={division}>
                              <input
                                type="checkbox"
                                checked={jobForm.sub_divisions.includes(division)}
                                onChange={(event) => setJobForm((current) => ({
                                  ...current,
                                  sub_divisions: event.target.checked
                                    ? [...current.sub_divisions, division]
                                    : current.sub_divisions.filter((item) => item !== division),
                                  error: null,
                                  success: '',
                                }))}
                                disabled={jobForm.isSaving}
                              />
                              {division}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ) : null}
                    <label>
                      <span>Type</span>
                      <select
                        value={jobForm.job_type}
                        onChange={(event) => setJobForm((current) => ({ ...current, job_type: event.target.value, error: null, success: '' }))}
                        disabled={jobForm.isSaving}
                      >
                        <option value="job">Job</option>
                        <option value="service_call">Service Call</option>
                      </select>
                    </label>
                    <label>
                      <span>Service call #</span>
                      <input
                        type="text"
                        value={jobForm.service_call_number}
                        onChange={(event) => setJobForm((current) => ({ ...current, service_call_number: event.target.value, error: null, success: '' }))}
                        placeholder="Optional"
                        disabled={jobForm.isSaving || jobForm.job_type !== 'service_call'}
                      />
                    </label>
                    <label className="job-create-form__wide">
                      <span>Address line 1</span>
                      <input
                        type="text"
                        value={jobForm.address_line1}
                        onChange={(event) => {
                          const address=event.target.value;
                          setJobForm((current) => {
                            const useDefault=current.job_type!=='service_call'&&(current.jobNumberAutofilled||!current.job_number.trim());
                            return { ...current,address_line1:address,...(useDefault?{job_number:address.trim(),jobNumberAutofilled:true}:{}),error:null,success:'' };
                          });
                        }}
                        placeholder="Street address"
                        disabled={jobForm.isSaving}
                      />
                    </label>
                    <label className="job-create-form__wide">
                      <span>Address line 2</span>
                      <input
                        type="text"
                        value={jobForm.address_line2}
                        onChange={(event) => setJobForm((current) => ({ ...current, address_line2: event.target.value, error: null, success: '' }))}
                        placeholder="Suite, floor, or unit"
                        disabled={jobForm.isSaving}
                      />
                    </label>
                    <label>
                      <span>City</span>
                      <input
                        type="text"
                        value={jobForm.city}
                        onChange={(event) => setJobForm((current) => ({ ...current, city: event.target.value, error: null, success: '' }))}
                        disabled={jobForm.isSaving}
                      />
                    </label>
                    <label>
                      <span>State</span>
                      <input
                        type="text"
                        value={jobForm.state}
                        onChange={(event) => setJobForm((current) => ({ ...current, state: event.target.value, error: null, success: '' }))}
                        disabled={jobForm.isSaving}
                      />
                    </label>
                    <label>
                      <span>Postal code</span>
                      <input
                        type="text"
                        value={jobForm.postal_code}
                        onChange={(event) => setJobForm((current) => ({ ...current, postal_code: event.target.value, error: null, success: '' }))}
                        disabled={jobForm.isSaving}
                      />
                    </label>
                    <label className="job-create-form__wide">
                      <span>Description</span>
                      <textarea
                        rows={3}
                        value={jobForm.description}
                        onChange={(event) => setJobForm((current) => ({ ...current, description: event.target.value, error: null, success: '' }))}
                        placeholder="Scope summary"
                        disabled={jobForm.isSaving}
                      />
                    </label>
                    <label className="job-create-form__wide">
                      <span>Notes</span>
                      <textarea
                        rows={3}
                        value={jobForm.notes}
                        onChange={(event) => setJobForm((current) => ({ ...current, notes: event.target.value, error: null, success: '' }))}
                        placeholder="Internal notes"
                        disabled={jobForm.isSaving}
                      />
                    </label>
                  </div>
                  {jobForm.error ? (
                    <StatePanel tone="danger" eyebrow="Create Failed" title="Job was not created" description={jobForm.error.message || 'Unexpected job create error.'} compact />
                  ) : null}
                  {jobForm.success ? (
                    <StatePanel tone="success" eyebrow="Saved" title="Job created" description={jobForm.success} compact />
                  ) : null}
                  <div className="job-create-form__actions">
                    <button
                      type="submit"
                      className="primary-button"
                      disabled={jobForm.isSaving || !jobForm.name.trim() || (mode === 'create' && !['Construction', 'Electrical', 'Admin'].includes(jobForm.division))}
                    >
                      <Plus aria-hidden="true" /> {jobForm.isSaving ? 'Saving...' : mode === 'create' ? 'Create Job' : 'Save Job'}
                    </button>
                  </div>
                </form>
              ) : (
                <StatePanel
                  eyebrow={mode === 'create' ? 'Create Locked' : 'Edit Locked'}
                  title={mode === 'create' ? 'You do not have permission to create jobs' : 'You do not have permission to edit this job'}
                  description={mode === 'create'
                    ? 'Contact an administrator if you need access.'
                    : 'Contact an administrator if you need edit access.'}
                  tone="warning"
                  actions={(
                    <button type="button" className="secondary-button" onClick={returnToJobList}>
                      Back to Jobs
                    </button>
                  )}
                />
              )
            ) : (
              <>
                <RecordHeader
                  eyebrow="Selected Job"
                  title={selectedJob ? jobLabel(selectedJob) : 'No job selected'}
                  description={selectedJob
                    ? 'Manage job details, finances, documents, schedule, and history.'
                    : 'Select a job from the Jobs directory.'}
                  meta={selectedJob ? [
                    { label: 'Status', value: formatStatus(selectedJob.status) },
                    { label: 'Division', value: selectedJob.division || 'Unassigned' },
                    { label: 'Sub-divisions', value: (selectedJob.sub_divisions || []).map((item) => item.division).join(', ') || 'None' },
                    { label: 'Manage', value: canManageSelectedJob ? 'Granted' : 'Read only' },
                  ] : []}
                  actions={selectedJob && (canManageSelectedJob||canEditDivisionNames) ? (
                    <>
                      <button type="button" className="secondary-button" disabled={showForecast||v2FinancialsDirty} onClick={returnToJobList}>Back to Jobs</button>
                      {canManageSelectedJob && activeTab === 'buyout' ? <button type="button" className="primary-button" onClick={startBuyoutCreate}><Plus aria-hidden="true" /> Add Buyout</button> : null}
                      <RecordEditMenu key={`${selectedJob.id}:${activeTab}`} triggerRef={jobEditTriggerRef} menuLabel="Job edit options" disabled={Boolean(jobAction.action)||divisionNameEditor.open} options={[
                        ...(canManageSelectedJob?[{key:'details',label:'Job Details',disabled:hasActiveEdit,onSelect:()=>guardPermit(startJobEdit)}]:[]),
                        ...(canEditDivisionNames?[{key:'division-names',label:'Division Names',disabled:hasActiveEdit,onSelect:startDivisionNameEdit}]:[]),
                      ]}/>
                      {hasActiveEdit?<small className="job-edit-hint">Save or cancel the current edit before choosing another edit option.</small>:null}
                      {canManageSelectedJob?<button type="button" className="secondary-button secondary-button--danger" onClick={handleJobArchive} disabled={Boolean(jobAction.action)}>
                        {jobAction.action === 'archive' ? 'Archiving...' : 'Archive'}
                      </button>:null}
                    </>
                  ) : null}
                />
                {jobAction.error ? (
                  <StatePanel tone="danger" eyebrow="Job Action Failed" title="Could not complete this job action" description={jobAction.error.message || 'Unexpected job action error.'} compact />
                ) : null}
                {jobAction.success ? (
                  <StatePanel tone="success" eyebrow="Saved" title="Job action complete" description={jobAction.success} compact />
                ) : null}
                {isEditingDivisionNames?<section className="job-edit-mode" aria-label="Division names editing" ref={divisionNameModeRef} tabIndex={-1}>
                  <div><h3>Editing division names</h3><p>Save each project name or use the catalogue name. Done returns to normal viewing.</p></div>
                  <button type="button" className="primary-button" onClick={finishDivisionNameEdit} disabled={divisionNameEditor.open||hasActiveEdit}>Done</button>
                </section>:null}
                <WorkspaceTabs
                  tabs={showForecast||v2FinancialsDirty ? visibleTabs.map((tab) => ({ ...tab, disabled: true, description: 'Close the financial workspace to change sections.' })) : visibleTabs}
                  activeKey={activeTab}
                  onChange={next=>{if (!showForecast&&!v2FinancialsDirty) guardPermit(()=>{setV2BillingContext(null);setPermitPanelState({dirty:false,busy:false});setApprovedAdjustmentJob(null);setActiveTab(next);});}}
                  ariaLabel="Job detail sections"
                />
                {selectedJob && activeTab === 'overview' ? <JobResponsibilities jobId={selectedJob.id} canManage={canManageSelectedJob && ['Manager', 'Director', 'Developer'].includes(permissions.role)} /> : null}
                {renderActiveTab()}
              </>
            )}
          </article> : null}
        </div>
      </div>
      <ConfirmDialog open={!!leavePermit} title="Discard permit register edits?" description="Leave this form and return to the saved register." onCancel={()=>setLeavePermit(null)} onConfirm={()=>{const action=leavePermit;setLeavePermit(null);setPermitPanelState({dirty:false,busy:false});permitNavigationApproved.current=true;try{action?.();}finally{permitNavigationApproved.current=false;}}} />
      <ConfirmDialog open={budgetReasonOpen} title="Justify protected financial changes" confirmLabel="Save financial line"
        requireReason isSubmitting={budgetForm.isSaving} onCancel={() => setBudgetReasonOpen(false)}
        onConfirm={(reason) => handleBudgetSave(null, reason)}>
        {budgetForm.error ? <StatePanel tone="danger" title="Financial line not saved" description={budgetForm.error.message} compact /> : null}
      </ConfirmDialog>
      {jobConfirmation ? (
        <ConfirmDialog
          open
          onCancel={cancelJobConfirmation}
          onConfirm={confirmJobConfirmation}
          title={confirmationCopy()?.title}
          description={confirmationCopy()?.description}
          confirmLabel={confirmationCopy()?.confirmLabel}
          tone={confirmationCopy()?.tone}
          requireReason={!['job-archive', 'schedule-archive', 'assignment', 'budget-delete', 'revenue-delete'].includes(jobConfirmation.kind) && !(jobConfirmation.kind === 'document-archive' && jobConfirmation.record?.owner_type !== 'change_order')}
          isSubmitting={jobConfirmation.kind === 'document-archive' && Boolean(documentAction.id)}
          reasonLabel={['assignment', 'assignment-role'].includes(jobConfirmation.kind) ? 'Assignment reason' : jobConfirmation.kind === 'buyout-award' ? 'Award reason' : 'Archive reason'}
          reasonHint="This reason is recorded in the job audit history."
          reasonPlaceholder={jobConfirmation.kind === 'assignment-role' ? 'Why should this project role change?' : jobConfirmation.kind === 'assignment' ? 'Why should this person be assigned or removed?' : jobConfirmation.kind === 'buyout-award' ? 'Why is this vendor being awarded?' : 'Why should this record be archived?'}
        >{jobConfirmation.kind === 'document-archive' && documentAction.error ? <p role="alert">{documentAction.error.message}</p> : null}</ConfirmDialog>
      ) : null}
    </>
  );
}
