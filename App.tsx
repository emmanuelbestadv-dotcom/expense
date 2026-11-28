import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  getLocalSettings, 
  saveLocalSettings, 
  getLocalExpenses, 
  saveLocalExpenses, 
  getLocalFunds, 
  saveLocalFunds, 
  getLocalCategories, 
  saveLocalCategories, 
  getLocalNotifications, 
  saveLocalNotifications, 
  getLocalReimbursements,
  saveLocalReimbursements,
  getLocalWhatsAppLogs,
  saveLocalWhatsAppLogs,
  saveLocalSavedStatements,
  calculateFinancialSummary, 
  syncWithGasBackend, 
  postToGasBackend,
  fetchFormResponsesFromGas
} from './utils/storage';

const STATUS_HISTORY_KEY = 'u3_expense_status_history';

function getLocalStatusHistory(): Record<string, 'Pending' | 'Approved' | 'Declined'> {
  try {
    const raw = localStorage.getItem(STATUS_HISTORY_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalStatusHistory(map: Record<string, 'Pending' | 'Approved' | 'Declined'>) {
  try {
    localStorage.setItem(STATUS_HISTORY_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch (e) {
    // Ignore audio error
  }
}
import { CompanySettings, Expense, FundsReceived, Category, NotificationItem, Reimbursement, WhatsAppLog, WhatsAppMessageType } from './types';
import { isReferenceTaken, generateUniqueExpenseId, generateUniqueFundReference } from './utils/reference';
import { generateApprovalWhatsAppMessage } from './utils/googleAppsScriptCode';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { ExpenseManagementView } from './components/ExpenseManagementView';
import { ApprovalHistoryView } from './components/ApprovalHistoryView';
import { ApprovalMessageModal } from './components/ApprovalMessageModal';
import { FundsReceivedView } from './components/FundsReceivedView';
import { ReportsView } from './components/ReportsView';
import { CategoriesView } from './components/CategoriesView';
import { NotificationsView } from './components/NotificationsView';
import { SettingsView } from './components/SettingsView';
import { LoginScreen } from './components/LoginScreen';
import { NotificationDetailModal } from './components/NotificationDetailModal';
import { ReimbursementsView } from './components/ReimbursementsView';
import { WhatsAppHistoryView } from './components/WhatsAppHistoryView';
import { ApprovalCenterView, FormResponseRecord } from './components/ApprovalCenterView';

export default function App() {
  // Auth state
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('u3_is_authenticated') === 'true';
  });

  // Current Navigation Tab
  const [currentTab, setCurrentTab] = useState<string>('dashboard');

  // Application Data States
  const [settings, setSettings] = useState<CompanySettings>(() => {
    const s = getLocalSettings();
    let updated = false;
    if (s.companyName !== 'U3U SECURITY SERVICES LIMITED') {
      s.companyName = 'U3U SECURITY SERVICES LIMITED';
      updated = true;
    }
    if (s.managingDirectorName !== 'MR. UBONG UDOBONG, MD') {
      s.managingDirectorName = 'MR. UBONG UDOBONG, MD';
      updated = true;
    }
    if (s.companyLogo && s.companyLogo.includes('unsplash.com')) {
      s.companyLogo = '';
      updated = true;
    }
    if (updated) {
      saveLocalSettings(s);
    }
    return s;
  });
  const [expenses, setExpenses] = useState<Expense[]>(getLocalExpenses);
  const [funds, setFunds] = useState<FundsReceived[]>(getLocalFunds);
  const [categories, setCategories] = useState<Category[]>(getLocalCategories);
  const [notifications, setNotifications] = useState<NotificationItem[]>(getLocalNotifications);
  const notificationsRef = useRef<NotificationItem[]>(notifications);
  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);
  const [reimbursements, setReimbursements] = useState<Reimbursement[]>(getLocalReimbursements);
  const [whatsappLogs, setWhatsappLogs] = useState<WhatsAppLog[]>(getLocalWhatsAppLogs);
  const [formResponsesRecords, setFormResponsesRecords] = useState<FormResponseRecord[]>([]);

  // Helper function to log WhatsApp messages automatically
  const logWhatsAppMessage = useCallback((logData: {
    recipient: string;
    messageType: WhatsAppMessageType;
    expenseId?: string;
    message: string;
  }) => {
    const now = new Date();
    const newLog: WhatsAppLog = {
      id: `wa-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: now.toISOString().split('T')[0],
      time: now.toTimeString().split(' ')[0], // HH:mm:ss
      recipient: logData.recipient || 'MR. UBONG UDOBONG, MD',
      messageType: logData.messageType,
      expenseId: logData.expenseId,
      message: logData.message,
      status: 'Generated',
      createdAt: now.toISOString(),
    };
    setWhatsappLogs((prev) => {
      const updated = [newLog, ...prev];
      saveLocalWhatsAppLogs(updated);
      return updated;
    });
  }, []);

  const handleDeleteWhatsAppLog = useCallback((idOrIds: string | string[]) => {
    const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
    const idSet = new Set(ids);
    setWhatsappLogs((prev) => {
      const updated = prev.filter((l) => !idSet.has(l.id));
      saveLocalWhatsAppLogs(updated);
      return updated;
    });
  }, []);

  const handleDeleteReimbursement = useCallback((reimbursementId: string | string[]) => {
    const ids = Array.isArray(reimbursementId) ? reimbursementId : [reimbursementId];
    const idSet = new Set(ids);

    setReimbursements((prev) => {
      const updated = prev.filter((r) => !idSet.has(r.id));
      saveLocalReimbursements(updated);
      return updated;
    });

    if (settings.webAppUrl) {
      ids.forEach((id) => {
        postToGasBackend(settings.webAppUrl, {
          action: 'deleteReimbursement',
          reimbursementId: id,
        }).then(() => performSync(true));
      });
    }
  }, [settings.webAppUrl]);

  // Search & Modals
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreatingNewExpense, setIsCreatingNewExpense] = useState(false);
  const [isCompletedEntryMode, setIsCompletedEntryMode] = useState(false);
  const [isCreatingNewFund, setIsCreatingNewFund] = useState(false);
  const [highlightedExpenseId, setHighlightedExpenseId] = useState<string | null>(null);
  const [selectedApprovalMsgExpenseId, setSelectedApprovalMsgExpenseId] = useState<string | null>(null);
  const [selectedNotifExpenseId, setSelectedNotifExpenseId] = useState<string | null>(null);

  // Refs for tracking state without stale closure issues
  const isSyncingRef = useRef(false);
  const isClearingDataRef = useRef(false);
  const poppedNotifRef = useRef<Set<string>>(new Set());
  const poppedDecisionsRef = useRef<Set<string>>(
    (() => {
      try {
        const saved = localStorage.getItem('u3u_popped_decisions');
        return saved ? new Set(JSON.parse(saved)) : new Set();
      } catch {
        return new Set();
      }
    })()
  );
  const statusHistoryRef = useRef<Record<string, 'Pending' | 'Approved' | 'Declined'>>(getLocalStatusHistory());

  // Derived single source of truth for modals from expenses state
  const activeNotifExpense = React.useMemo(() => {
    if (!selectedNotifExpenseId) return null;
    const target = selectedNotifExpenseId.trim().toLowerCase();
    const targetClean = target.replace(/[^a-z0-9]/g, '');
    const found = expenses.find((e) => {
      const k1 = String(e.expenseId || '').trim().toLowerCase();
      const k2 = String(e.id || '').trim().toLowerCase();
      const c1 = k1.replace(/[^a-z0-9]/g, '');
      const c2 = k2.replace(/[^a-z0-9]/g, '');
      return k1 === target || k2 === target || (targetClean.length > 0 && (c1 === targetClean || c2 === targetClean));
    });

    if (found) {
      const expCode = found.expenseId || found.id;
      const normKey = String(expCode).toUpperCase().replace(/[^A-Z0-9]/g, '');
      const trackedStatus = statusHistoryRef.current[normKey];
      if (trackedStatus) {
        return {
          ...found,
          approvalStatus: trackedStatus,
        };
      }
      return found;
    }

    const matchingNotif = notifications.find(n => n.id === selectedNotifExpenseId || n.expenseId === selectedNotifExpenseId);
    if (matchingNotif) {
      return {
        id: matchingNotif.id,
        expenseId: matchingNotif.expenseId || matchingNotif.id,
        date: matchingNotif.date ? matchingNotif.date.split('T')[0] : new Date().toISOString().split('T')[0],
        category: matchingNotif.type.toUpperCase(),
        person: matchingNotif.title,
        reason: matchingNotif.message,
        amount: 0,
        approvalStatus: matchingNotif.type === 'decline' ? 'Declined' : 'Approved',
        paymentStatus: 'Not Paid',
      } as Expense;
    }

    return null;
  }, [selectedNotifExpenseId, expenses, notifications]);

  const activeApprovalMsgExpense = React.useMemo(() => {
    if (!selectedApprovalMsgExpenseId) return null;
    const target = selectedApprovalMsgExpenseId.trim().toLowerCase();
    const targetClean = target.replace(/[^a-z0-9]/g, '');
    return (
      expenses.find((e) => {
        const k1 = String(e.expenseId || '').trim().toLowerCase();
        const k2 = String(e.id || '').trim().toLowerCase();
        const c1 = k1.replace(/[^a-z0-9]/g, '');
        const c2 = k2.replace(/[^a-z0-9]/g, '');
        return k1 === target || k2 === target || (targetClean.length > 0 && (c1 === targetClean || c2 === targetClean));
      }) || null
    );
  }, [selectedApprovalMsgExpenseId, expenses]);

  // Syncing state
  const [isSyncing, setIsSyncing] = useState(false);

  // Sync state correctly to ref
  useEffect(() => {
    isSyncingRef.current = isSyncing;
  }, [isSyncing]);

  // Refs for tracking changes and avoiding stale closures
  const expensesRef = useRef<Expense[]>(expenses);
  useEffect(() => {
    expensesRef.current = expenses;
  }, [expenses]);

  const fundsRef = useRef<FundsReceived[]>(funds);
  useEffect(() => {
    fundsRef.current = funds;
  }, [funds]);

  // Save changes locally whenever state updates
  useEffect(() => {
    saveLocalSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveLocalExpenses(expenses);
  }, [expenses]);

  useEffect(() => {
    saveLocalFunds(funds);
  }, [funds]);

  useEffect(() => {
    saveLocalCategories(categories);
  }, [categories]);

  useEffect(() => {
    saveLocalNotifications(notifications);
  }, [notifications]);

  // Synchronize notifications with expenses as single source of truth
  useEffect(() => {
    if (expenses.length === 0) return;
    setNotifications((prevNotifs) => {
      let changed = false;
      const updated = prevNotifs.map((notif) => {
        if (!notif.expenseId) return notif;
        const cleanId = String(notif.expenseId).trim().toLowerCase();
        const matchedExp = expenses.find(
          (e) => (e.expenseId || '').trim().toLowerCase() === cleanId || (e.id || '').trim().toLowerCase() === cleanId
        );
        if (!matchedExp || !matchedExp.approvalStatus) return notif;

        const statusStr = (matchedExp.approvalStatus || '').toString().trim();
        const isApproved = statusStr === 'Approved' || statusStr.toLowerCase().includes('approve');
        const isDeclined = !isApproved && (statusStr === 'Declined' || statusStr.toLowerCase().includes('declin'));

        if (isApproved && (notif.type === 'decline' || (notif.title || '').toLowerCase().includes('declin'))) {
          changed = true;
          return {
            ...notif,
            type: 'approval' as const,
            title: 'Expense Approved',
            message: `Expense ${matchedExp.expenseId || matchedExp.id} has been Approved. You may now proceed with payment.`,
          };
        }
        if (isDeclined && (notif.type === 'approval' || (notif.title || '').toLowerCase().includes('approve'))) {
          changed = true;
          return {
            ...notif,
            type: 'decline' as const,
            title: 'Expense Declined',
            message: `Expense ${matchedExp.expenseId || matchedExp.id} has been Declined. Do not make payment.`,
          };
        }
        return notif;
      });
      return changed ? updated : prevNotifs;
    });
  }, [expenses]);

  const handleClearDemoData = async () => {
    isClearingDataRef.current = true;

    // 1. Clear all operational and financial records from state
    setExpenses([]);
    setFunds([]);
    setNotifications([]);
    setReimbursements([]);
    setWhatsappLogs([]);
    setHighlightedExpenseId(null);
    setSelectedApprovalMsgExpenseId(null);
    setSelectedNotifExpenseId(null);
    setIsCreatingNewExpense(false);
    setIsCompletedEntryMode(false);
    setIsCreatingNewFund(false);

    // 2. Clear refs and temporary sets immediately
    expensesRef.current = [];
    fundsRef.current = [];
    poppedNotifRef.current.clear();

    // 3. Persist empty arrays to localStorage for all operational keys and clean up any leftover keys
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('u3_') && key !== 'u3_settings_v2' && key !== 'u3_is_authenticated' && key !== 'u3_admin_password_v2' && key !== 'u3_categories_v2') {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch (e) {
      console.error('Error clearing storage keys:', e);
    }

    saveLocalExpenses([]);
    saveLocalFunds([]);
    saveLocalNotifications([]);
    saveLocalReimbursements([]);
    saveLocalWhatsAppLogs([]);
    saveLocalSavedStatements([]);

    // 4. Clear from Google Sheets if connected (GET & POST for total reliability)
    if (settings.webAppUrl && settings.webAppUrl.startsWith('http')) {
      setIsSyncing(true);
      try {
        await fetch(`${settings.webAppUrl}?action=clearDemoData&t=${Date.now()}`).catch(() => {});
        await postToGasBackend(settings.webAppUrl, {
          action: 'clearDemoData'
        }).catch(() => {});
      } catch (e) {
        console.error('Error clearing data from backend:', e);
      } finally {
        setIsSyncing(false);
      }
    }

    setTimeout(() => {
      isClearingDataRef.current = false;
    }, 10000);
    
    setCurrentTab('dashboard');
  };

  // Auth Handler
  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    localStorage.setItem('u3_is_authenticated', 'true');
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('u3_is_authenticated');
  };

  // Google Sheets Auto Sync & Manual Sync
  const performSync = useCallback(async (force = false) => {
    if (!settings.webAppUrl) return;
    if (isClearingDataRef.current && !force) return;
    if (isSyncingRef.current && !force) return;
    isSyncingRef.current = true;
    setIsSyncing(true);

    try {
      const res = await syncWithGasBackend(settings.webAppUrl);
      if (res.success) {
        if (isClearingDataRef.current && !force) return;

        // 0. Process Form Responses if returned
        if (res.formResponses && res.formResponses.length > 0) {
          processFormResponses(res.formResponses);
        }

        // 1. Process Raw Notifications from backend (newest first)
        const rawNotifList = Array.isArray(res.notifications) ? [...res.notifications].reverse() : [];
        const rawNotifs: NotificationItem[] = rawNotifList.map((n: any) => {
          const rawType = String(n.type || n.Type || n.messageType || '').toLowerCase();
          let type: 'approval' | 'decline' | 'system' | 'payment' = 'system';
          if (rawType.includes('approval') || (n.title && String(n.title).toLowerCase().includes('approved'))) {
            type = 'approval';
          } else if (rawType.includes('decline') || (n.title && String(n.title).toLowerCase().includes('declined'))) {
            type = 'decline';
          } else if (rawType.includes('payment')) {
            type = 'payment';
          }

          const rawRead = n.read !== undefined ? n.read : (n.readStatus !== undefined ? n.readStatus : n['Read Status']);
          let isRead = false;
          if (typeof rawRead === 'boolean') {
            isRead = rawRead;
          } else if (typeof rawRead === 'string') {
            const str = rawRead.trim().toLowerCase();
            isRead = str === 'read' || str === 'true' || str === 'yes';
          }

          return {
            id: String(n.id || n.notifId || n['Notification ID'] || `notif-${Date.now()}-${Math.random()}`).trim(),
            date: String(n.date || n['Date'] || n['Date & Time'] || new Date().toISOString()).trim(),
            title: String(n.title || n['Title'] || '').trim(),
            message: String(n.message || n['Message'] || '').trim(),
            type,
            read: isRead,
            expenseId: String(n.expenseId || n.expenseid || n['Expense ID'] || n['expense_id'] || '').trim(),
          };
        });

        // 2. Process Raw Expenses from backend
        if (res.expenses !== undefined) {
          const rawBackendExp = res.expenses.map((raw: any) => {
            const expenseId = String(raw.expenseId || raw.expenseid || raw['Expense ID'] || raw['expense_id'] || raw.id || raw.ID || '').trim();
            const rawStatus = String(raw.approvalStatus || raw.approvalstatus || raw['Approval Status'] || raw['approval_status'] || raw.status || raw['Status'] || raw.approval || '').trim();
            const rawDecline = String(raw.declineReason || raw.declinereason || raw['Decline Reason'] || raw['decline_reason'] || raw.remarks || raw.Remarks || '').trim();
            const rawPayment = String(raw.paymentStatus || raw.paymentstatus || raw['Payment Status'] || raw['payment_status'] || '').trim();
            const person = String(raw.person || raw.personcarryingoutexpense || raw['Person Carrying Out Expense'] || '').trim();
            const reason = String(raw.reason || raw.reasonforexpense || raw['Reason for Expense'] || '').trim();
            const amount = Number(raw.amount || raw.Amount || 0);
            const category = String(raw.category || raw.Category || 'General').trim();
            const date = String(raw.date || raw.Date || '').trim();
            const remarks = String(raw.remarks || raw.Remarks || '').trim();

            return {
              ...raw,
              expenseId,
              approvalStatus: rawStatus || 'Pending',
              declineReason: rawDecline,
              paymentStatus: rawPayment || 'Not Paid',
              person,
              reason,
              amount,
              category,
              date,
              remarks,
            };
          });

          const validExp = rawBackendExp.filter((e) => Boolean(e.expenseId || e.id));
          const currentExpenses = expensesRef.current;

          // Apply Form Responses statusHistory decisions to validExp
          validExp.forEach((exp) => {
            const rawKey = String(exp.expenseId || exp.id || '').trim();
            const normKey = rawKey.toUpperCase().replace(/[^A-Z0-9]/g, '');
            const formDecision = statusHistoryRef.current[normKey];
            if (formDecision && formDecision !== 'Pending') {
              exp.approvalStatus = formDecision;
            }
          });

          // Cross-reference notifications to update expense approval status if notification exists
          rawNotifs.forEach((notif) => {
            if (!notif.expenseId) return;
            const notifExpKey = String(notif.expenseId).trim().toLowerCase();
            const notifCleanKey = notifExpKey.replace(/[^a-z0-9]/g, '');
            const isAppNotif = notif.type === 'approval' || (notif.title && notif.title.toLowerCase().includes('approved'));
            const isDecNotif = notif.type === 'decline' || (notif.title && notif.title.toLowerCase().includes('declined'));

            if (isAppNotif || isDecNotif) {
              validExp.forEach((exp) => {
                const expKey = String(exp.expenseId || exp.id || '').trim().toLowerCase();
                const expCleanKey = expKey.replace(/[^a-z0-9]/g, '');
                if (expKey === notifExpKey || (expCleanKey.length > 0 && expCleanKey === notifCleanKey)) {
                  if (isAppNotif && exp.approvalStatus !== 'Approved') {
                    console.log(`[performSync] Cross-referencing: updating expense ${exp.expenseId} status to Approved from notification`);
                    exp.approvalStatus = 'Approved';
                    exp.declineReason = '';
                    exp.updatedAt = new Date().toISOString();
                  } else if (isDecNotif && exp.approvalStatus !== 'Declined') {
                    console.log(`[performSync] Cross-referencing: updating expense ${exp.expenseId} status to Declined from notification`);
                    exp.approvalStatus = 'Declined';
                    if (!exp.declineReason && notif.message) {
                      exp.declineReason = notif.message;
                    }
                    exp.updatedAt = new Date().toISOString();
                  }
                }
              });
            }
          });

          if (validExp.length === 0) {
            setExpenses([]);
            saveLocalExpenses([]);
            expensesRef.current = [];
          } else {
            validExp.forEach((newExp, index) => {
              const oldExp = currentExpenses.find(
                (e) =>
                  (e.expenseId && newExp.expenseId && String(e.expenseId).trim().toLowerCase() === String(newExp.expenseId).trim().toLowerCase()) ||
                  (e.id && newExp.id && String(e.id).trim().toLowerCase() === String(newExp.id).trim().toLowerCase()) ||
                  (e.id && newExp.expenseId && String(e.id).trim().toLowerCase() === String(newExp.expenseId).trim().toLowerCase()) ||
                  (e.expenseId && newExp.id && String(e.expenseId).trim().toLowerCase() === String(newExp.id).trim().toLowerCase()) ||
                  (e.expenseId && newExp.expenseId && e.expenseId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === newExp.expenseId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase())
              );

              if (oldExp) {
                if (oldExp.approvalStatus !== newExp.approvalStatus) {
                  newExp.updatedAt = new Date().toISOString();
                }
                // Preserve local Paid status if backend hasn't updated yet
                if (oldExp.paymentStatus === 'Paid') {
                  newExp.paymentStatus = 'Paid';
                }
              }
              newExp.id = oldExp?.id || `exp-${newExp.expenseId}-${index}-${Date.now()}`;
            });

            // Retain local expenses not yet returned by backend
            const backendExpIds = new Set<string>();
            validExp.forEach((e) => {
              if (e.expenseId) {
                backendExpIds.add(String(e.expenseId).trim().toLowerCase());
                backendExpIds.add(String(e.expenseId).replace(/[^a-z0-9]/g, '').toLowerCase());
              }
              if (e.id) backendExpIds.add(String(e.id).trim().toLowerCase());
            });

            const pendingLocalExp = currentExpenses.filter((e) => {
              const key1 = e.expenseId ? String(e.expenseId).trim().toLowerCase() : '';
              const key1Clean = e.expenseId ? String(e.expenseId).replace(/[^a-z0-9]/g, '').toLowerCase() : '';
              const key2 = e.id ? String(e.id).trim().toLowerCase() : '';
              const expIdInBackend = (key1 && backendExpIds.has(key1)) || (key1Clean && backendExpIds.has(key1Clean));
              const idInBackend = key2 && backendExpIds.has(key2);
              return !expIdInBackend && !idInBackend;
            });

            // Map deduplication: backend items first to overwrite local pending copies with latest status
            const expMap = new Map<string, Expense>();
            [...validExp, ...pendingLocalExp].forEach((exp) => {
              if (!exp.expenseId) {
                exp.expenseId = generateUniqueExpenseId(Array.from(expMap.values()), fundsRef.current);
              }
              const key = String(exp.expenseId || exp.id).trim().toLowerCase();
              if (key && !expMap.has(key)) {
                expMap.set(key, exp);
              }
            });

            const finalExpenses = Array.from(expMap.values());
            setExpenses(finalExpenses);
            expensesRef.current = finalExpenses;
            saveLocalExpenses(finalExpenses);
          }
        }

        if (res.funds !== undefined) {
          const validFunds = res.funds.filter((f) => Boolean(f.id || f.reference));
          const currentFunds = fundsRef.current;

          if (validFunds.length === 0) {
            setFunds([]);
            saveLocalFunds([]);
            fundsRef.current = [];
          } else {
            const backendFundKeys = new Set<string>();
            validFunds.forEach((f) => {
              if (f.id) backendFundKeys.add(String(f.id).trim().toLowerCase());
              if (f.reference) backendFundKeys.add(String(f.reference).trim().toLowerCase());
            });

            const pendingLocalFunds = currentFunds.filter((f) => {
              const idKey = f.id ? String(f.id).trim().toLowerCase() : '';
              const refKey = f.reference ? String(f.reference).trim().toLowerCase() : '';
              const idInBackend = idKey && backendFundKeys.has(idKey);
              const refInBackend = refKey && backendFundKeys.has(refKey);
              return !idInBackend && !refInBackend;
            });

            const fundMap = new Map<string, FundsReceived>();
            [...pendingLocalFunds, ...validFunds].forEach((fund) => {
              if (!fund.reference) {
                fund.reference = generateUniqueFundReference(Array.from(fundMap.values()), expensesRef.current);
              }
              const refKey = fund.reference ? String(fund.reference).trim().toLowerCase() : '';
              const idKey = fund.id ? String(fund.id).trim().toLowerCase() : '';
              const primaryKey = refKey || idKey;

              if (primaryKey && !fundMap.has(primaryKey)) {
                fundMap.set(primaryKey, fund);
              }
            });

            const finalFunds = Array.from(fundMap.values());
            setFunds(finalFunds);
            fundsRef.current = finalFunds;
            saveLocalFunds(finalFunds);
          }
        }

        if (res.categories && res.categories.length > 0) {
          const mappedCategories: Category[] = res.categories
            .map((c: any) => ({
              id: c.id || c.categoryId || `cat-${Date.now()}`,
              name: (c.name || c.categoryname || c['Category Name'] || '').trim(),
              description: c.description || c.Description || '',
            }))
            .filter((c: Category) => Boolean(c.name));

          if (mappedCategories.length > 0) {
            const catMap = new Map<string, Category>();
            mappedCategories.forEach((cat) => {
              const key = cat.name.toLowerCase();
              if (!catMap.has(key)) {
                catMap.set(key, cat);
              }
            });
            const deduplicated = Array.from(catMap.values());
            setCategories(deduplicated);
            saveLocalCategories(deduplicated);
          }
        }

        // 3. Ensure all approved/declined expenses have an approval/decline notification record
        const localNotifs = getLocalNotifications();
        const syncedNotifs = [...rawNotifs];

        // Retain local notifications not yet returned in rawNotifs
        localNotifs.forEach((loc) => {
          if (!loc || !loc.title) return;
          const locExpKey = String(loc.expenseId || loc.id || '').replace(/[^a-z0-9]/g, '').toLowerCase();
          const locTitleKey = String(loc.title || '').trim().toLowerCase();
          const exists = syncedNotifs.some((sn) => {
            const snExpKey = String(sn.expenseId || sn.id || '').replace(/[^a-z0-9]/g, '').toLowerCase();
            const snTitleKey = String(sn.title || '').trim().toLowerCase();
            return (snExpKey === locExpKey && snTitleKey === locTitleKey) || sn.id === loc.id;
          });
          if (!exists) {
            syncedNotifs.unshift(loc);
          }
        });

        const activeExpenses = expensesRef.current;

        activeExpenses.forEach((exp) => {
          const statusStr = (exp.approvalStatus || '').toString().trim();
          const isApproved = statusStr === 'Approved' || statusStr.toLowerCase().includes('approve');
          const isDeclined = !isApproved && (statusStr === 'Declined' || statusStr.toLowerCase().includes('declin'));

          if (isApproved || isDeclined) {
            const expKey = String(exp.expenseId || exp.id).trim().toLowerCase();
            const expCleanKey = expKey.replace(/[^a-z0-9]/g, '');

            const exists = syncedNotifs.some((n) => {
              if (!n.expenseId) return false;
              const nKey = String(n.expenseId).trim().toLowerCase();
              const nCleanKey = nKey.replace(/[^a-z0-9]/g, '');
              const matchesExp = nKey === expKey || (nCleanKey.length > 0 && nCleanKey === expCleanKey);
              const matchesType = isApproved
                ? n.type === 'approval' || (n.title && n.title.toLowerCase().includes('approved'))
                : n.type === 'decline' || (n.title && n.title.toLowerCase().includes('declined'));
              return matchesExp && matchesType;
            });

            if (!exists) {
              syncedNotifs.unshift({
                id: `notif-auto-${expKey}-${Date.now()}`,
                date: exp.updatedAt || new Date().toISOString(),
                title: isApproved ? 'Expense Approved' : 'Expense Declined',
                message: isApproved
                  ? `Expense ${exp.expenseId || exp.id} has been Approved. You may now proceed with payment.`
                  : `Expense ${exp.expenseId || exp.id} has been Declined. Do not make payment.`,
                type: isApproved ? 'approval' : 'decline',
                read: false,
                expenseId: exp.expenseId || exp.id,
              });
            }
          }
        });

        // Deduplicate notifications: Keep newest notification per expense & type
        const seenNotifKeys = new Set<string>();
        const uniqueNotifs: NotificationItem[] = [];

        syncedNotifs.forEach((notif) => {
          if (notif.expenseId && (notif.type === 'approval' || notif.type === 'decline' || notif.type === 'payment')) {
            const cleanId = String(notif.expenseId).replace(/[^a-z0-9]/g, '').toLowerCase();
            const notifKey = `${cleanId}:${notif.type}`;
            if (seenNotifKeys.has(notifKey)) {
              return;
            }
            seenNotifKeys.add(notifKey);
          }
          uniqueNotifs.push(notif);
        });

        setNotifications(uniqueNotifs);
        saveLocalNotifications(uniqueNotifs);

        // 4. Trigger Immediate Popup Notification Modal for Unread Approval or Decline Notifications
        const unreadPopNotif = uniqueNotifs.find(
          (n) => !n.read && (n.type === 'approval' || n.type === 'decline') && Boolean(n.expenseId)
        );

        if (unreadPopNotif && unreadPopNotif.expenseId) {
          const popKey = `pop-${unreadPopNotif.id || unreadPopNotif.expenseId}`;
          if (!poppedNotifRef.current.has(popKey)) {
            poppedNotifRef.current.add(popKey);
            console.log('[performSync] Unread approval/decline notification found -> opening modal popup for:', unreadPopNotif.expenseId);
            setSelectedNotifExpenseId(unreadPopNotif.expenseId);
          }
        }
      }
    } catch (err) {
      console.warn('Sync attempt failed:', err);
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [settings.webAppUrl]);

  const [clearedDeclinedIds, setClearedDeclinedIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('u3u_cleared_declined_ids');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [viewedDeclinedIds, setViewedDeclinedIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('u3u_viewed_declined_ids');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const markDeclinedAsViewed = useCallback((id: string) => {
    if (!id) return;
    const rawId = String(id).trim();
    const cleanId = rawId.toUpperCase().replace(/[^A-Z0-9]/g, '');
    setViewedDeclinedIds((prev) => {
      if (prev.includes(rawId) || prev.includes(cleanId)) return prev;
      const updated = [...prev, rawId, cleanId];
      try {
        localStorage.setItem('u3u_viewed_declined_ids', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  }, []);

  const handleClearDeclined = useCallback((id: string) => {
    setClearedDeclinedIds((prev) => {
      const updated = Array.from(new Set([...prev, id]));
      try {
        localStorage.setItem('u3u_cleared_declined_ids', JSON.stringify(updated));
      } catch (err) {
        console.error(err);
      }
      return updated;
    });
  }, []);

  // Dedicated Processor for "Form Responses 1" Google Form responses
  const processFormResponses = useCallback((formResponses: Array<{ expenseId: string; approvalStatus: 'Pending' | 'Approved' | 'Declined'; declineReason?: string }>) => {
    if (!formResponses || formResponses.length === 0) return;
    setFormResponsesRecords(formResponses as FormResponseRecord[]);

    const currentHistory = { ...statusHistoryRef.current };
    const formMap = new Map<string, { approvalStatus: 'Pending' | 'Approved' | 'Declined'; declineReason?: string }>();
    const newlyDecidedItems: Array<{ expenseId: string; approvalStatus: 'Approved' | 'Declined'; declineReason?: string }> = [];

    formResponses.forEach((item) => {
      const rawExpId = String(item.expenseId || '').trim();
      if (!rawExpId) return;

      const normKey = rawExpId.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const currStatus: 'Pending' | 'Approved' | 'Declined' = 
        item.approvalStatus === 'Approved' ? 'Approved' :
        item.approvalStatus === 'Declined' ? 'Declined' : 'Pending';

      currentHistory[normKey] = currStatus;
      formMap.set(normKey, { approvalStatus: currStatus, declineReason: item.declineReason });

      if (currStatus !== 'Pending') {
        const decisionKey = `${normKey}_${currStatus}`;
        if (!poppedDecisionsRef.current.has(decisionKey)) {
          newlyDecidedItems.push({ expenseId: rawExpId, approvalStatus: currStatus, declineReason: item.declineReason });
        }
      }
    });

    statusHistoryRef.current = currentHistory;
    saveLocalStatusHistory(currentHistory);

    // Update local expenses approval status & decline reason immediately whenever it differs
    setExpenses((prevExpenses) => {
      let changed = false;
      const updated = prevExpenses.map((exp) => {
        const rawId = String(exp.expenseId || exp.id || '').trim();
        const normKey = rawId.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const formItem = formMap.get(normKey);
        const newStatus = formItem?.approvalStatus || currentHistory[normKey];

        if (newStatus && newStatus !== 'Pending') {
          const statusMismatch = exp.approvalStatus !== newStatus;
          const reasonMismatch = Boolean(formItem?.declineReason && exp.declineReason !== formItem.declineReason);

          if (statusMismatch || reasonMismatch) {
            changed = true;
            return {
              ...exp,
              approvalStatus: newStatus as 'Approved' | 'Declined',
              declineReason: formItem?.declineReason || exp.declineReason || '',
              updatedAt: new Date().toISOString(),
            };
          }
        }
        return exp;
      });

      if (changed) {
        expensesRef.current = updated;
        saveLocalExpenses(updated);
      }

      // Check if a new approval/decline decision was received to pop up a notification modal
      if (newlyDecidedItems.length > 0) {
        const firstItem = newlyDecidedItems[0];
        const normTarget = firstItem.expenseId.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const decisionKey = `${normTarget}_${firstItem.approvalStatus}`;

        if (!poppedDecisionsRef.current.has(decisionKey)) {
          poppedDecisionsRef.current.add(decisionKey);
          try {
            localStorage.setItem('u3u_popped_decisions', JSON.stringify(Array.from(poppedDecisionsRef.current)));
          } catch (e) {
            console.error(e);
          }

          playNotificationSound();
          setSelectedNotifExpenseId(firstItem.expenseId);
          setCurrentTab('approval_center');
        }
      }

      return changed ? updated : prevExpenses;
    });
  }, []);

  // MANDATED 1-SECOND MONITORING OF "Form Responses 1" SHEET
  useEffect(() => {
    if (!settings.webAppUrl) return;

    performSync();

    const intervalId = setInterval(async () => {
      if (isClearingDataRef.current) return;
      try {
        const res = await fetchFormResponsesFromGas(settings.webAppUrl);
        if (res.success && Array.isArray(res.formResponses)) {
          processFormResponses(res.formResponses);
        }
      } catch (err) {
        // Continuous background check
      }
    }, 1000);

    return () => clearInterval(intervalId);
  }, [settings.webAppUrl, processFormResponses, performSync]);

  // Financial calculations
  const summary = calculateFinancialSummary(expenses, funds, reimbursements, settings.initialOpeningBalance);
  const awaitingReimbursementCount = reimbursements.filter(r => r.status === 'Awaiting Reimbursement').length;

  const approvedCount = React.useMemo(() => {
    return expenses.filter((e) => {
      if (e.approvalStatus !== 'Approved' || e.paymentStatus === 'Paid') return false;
      const rawId = (e.expenseId || e.id || '').trim();
      return !clearedDeclinedIds.includes(rawId) && !clearedDeclinedIds.includes(e.id);
    }).length;
  }, [expenses, clearedDeclinedIds]);

  const declinedCount = React.useMemo(() => {
    return expenses.filter((e) => {
      if (e.approvalStatus !== 'Declined') return false;
      const rawId = (e.expenseId || e.id || '').trim();
      const cleanId = rawId.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const isCleared = clearedDeclinedIds.includes(rawId) || clearedDeclinedIds.includes(e.id);
      const isViewed = viewedDeclinedIds.includes(rawId) || viewedDeclinedIds.includes(cleanId) || viewedDeclinedIds.includes(e.id);
      return !isCleared && !isViewed;
    }).length;
  }, [expenses, clearedDeclinedIds, viewedDeclinedIds]);

  // Handlers for Expenses
  const handleSaveExpense = (expenseData: Partial<Expense>) => {
    const isCompleted = Boolean(expenseData.isCompletedEntry || expenseData.entryType === 'completed');

    const targetId = expenseData.id?.trim();
    const targetExpenseId = expenseData.expenseId?.trim();

    // 1. Check if updating an existing record
    const existingIndex = expenses.findIndex(
      (e) => (targetId && e.id === targetId) || (targetExpenseId && e.expenseId === targetExpenseId)
    );

    if (existingIndex >= 0) {
      const existing = expenses[existingIndex];
      const updatedExp: Expense = {
        ...existing,
        date: expenseData.date || existing.date,
        category: expenseData.category || existing.category,
        person: expenseData.person || existing.person,
        reason: expenseData.reason || existing.reason,
        amount: expenseData.amount !== undefined ? Number(expenseData.amount) : existing.amount,
        remarks: expenseData.remarks !== undefined ? expenseData.remarks : existing.remarks,
        paidBy: expenseData.paidBy || existing.paidBy,
        lateReason: expenseData.lateReason || existing.lateReason,
        approvalStatus: isCompleted ? 'Recorded – Pending Review' : (expenseData.approvalStatus || existing.approvalStatus),
        paymentStatus: isCompleted ? (expenseData.paidBy === 'Company Funds' ? 'Paid' : 'Not Paid') : (expenseData.paymentStatus || existing.paymentStatus),
        updatedAt: new Date().toISOString(),
      };

      const updatedExpenses = [...expenses];
      updatedExpenses[existingIndex] = updatedExp;
      setExpenses(updatedExpenses);
      saveLocalExpenses(updatedExpenses);

      const updatedStatus = (updatedExp.approvalStatus || '').toLowerCase();
      const isApproved = updatedStatus.includes('approve');
      const isDeclined = updatedStatus.includes('declin');

      if (isApproved || isDeclined) {
        const notifType: 'approval' | 'decline' = isApproved ? 'approval' : 'decline';
        const notifTitle = isApproved ? 'Expense Approved' : 'Expense Declined';
        const notifMsg = isApproved
          ? `Expense ${updatedExp.expenseId} has been Approved. You may now proceed with payment.`
          : `Expense ${updatedExp.expenseId} has been Declined. Do not make payment.`;

        const newApprovalNotif: NotificationItem = {
          id: `notif-${Date.now()}`,
          date: new Date().toISOString(),
          title: notifTitle,
          message: notifMsg,
          type: notifType,
          read: false,
          expenseId: updatedExp.expenseId || updatedExp.id,
        };

        setNotifications((prev) => {
          const cleanId = String(updatedExp.expenseId || updatedExp.id).replace(/[^a-z0-9]/g, '').toLowerCase();
          const filtered = prev.filter((n) => {
            if (!n.expenseId) return true;
            const cleanNId = String(n.expenseId).replace(/[^a-z0-9]/g, '').toLowerCase();
            return !(cleanNId === cleanId && n.type === notifType);
          });
          const updatedNotifList = [newApprovalNotif, ...filtered];
          saveLocalNotifications(updatedNotifList);
          return updatedNotifList;
        });

        setSelectedNotifExpenseId(updatedExp.expenseId || updatedExp.id);
      }

      if (settings.webAppUrl) {
        postToGasBackend(settings.webAppUrl, {
          action: 'saveExpense',
          data: updatedExp,
        }).then(() => performSync(true));
      }
      return;
    }

    // 2. Prevent rapid double-click duplicate submission (within 4 seconds)
    const recentDuplicate = expenses.find(
      (e) =>
        e.person === (expenseData.person || 'Staff') &&
        e.amount === (expenseData.amount || 0) &&
        e.reason === (expenseData.reason || '') &&
        e.date === (expenseData.date || new Date().toISOString().split('T')[0]) &&
        Date.now() - new Date(e.createdAt || 0).getTime() < 4000
    );

    if (recentDuplicate) {
      console.warn('Prevented rapid duplicate expense submission.');
      return;
    }

    // 3. Create new expense with strictly unique expenseId across expenses and funds
    let newExpenseId = expenseData.expenseId?.trim();
    if (!newExpenseId || isReferenceTaken(newExpenseId, expenses, fundsRef.current)) {
      newExpenseId = generateUniqueExpenseId(expenses, fundsRef.current);
    }

    const currentTimeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    const newExp: Expense = {
      id: expenseData.id || `exp-${Date.now()}`,
      expenseId: newExpenseId,
      date: expenseData.date || new Date().toISOString().split('T')[0],
      time: expenseData.time || currentTimeStr,
      category: expenseData.category || categories[0]?.name || 'General',
      person: expenseData.person || 'Staff',
      reason: expenseData.reason || '',
      amount: Number(expenseData.amount) || 0,
      remarks: expenseData.remarks || '',
      approvalStatus: isCompleted ? 'Recorded – Pending Review' : (expenseData.approvalStatus || 'Pending'),
      paymentStatus: isCompleted ? (expenseData.paidBy === 'Company Funds' ? 'Paid' : 'Not Paid') : (expenseData.paymentStatus || 'Not Paid'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isCompletedEntry: isCompleted,
      entryType: isCompleted ? 'completed' : 'request',
      paidBy: expenseData.paidBy,
      lateReason: expenseData.lateReason,
    };

    const updated = [newExp, ...expenses];
    setExpenses(updated);
    saveLocalExpenses(updated);

    if (isCompleted && expenseData.paidBy === 'Personal Funds (Reimbursement)') {
      const newReimb: Reimbursement = {
        id: `reimb-${Date.now()}`,
        expenseId: newExp.expenseId,
        expenseRecordId: newExp.id,
        date: newExp.date,
        time: newExp.time || currentTimeStr,
        person: newExp.person,
        reason: newExp.reason,
        amount: newExp.amount,
        status: 'Awaiting Reimbursement',
        createdAt: new Date().toISOString(),
      };
      const updatedReimbs = [newReimb, ...reimbursements];
      setReimbursements(updatedReimbs);
      saveLocalReimbursements(updatedReimbs);
    }

    // Set initial status to Pending in history (wait silently without creating notifications)
    const normKey = (newExp.expenseId || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    statusHistoryRef.current[normKey] = 'Pending';
    saveLocalStatusHistory(statusHistoryRef.current);

    if (isCompleted) {
      const newNotif: NotificationItem = {
        id: `notif-completed-${normKey}-${Date.now()}`,
        date: new Date().toISOString(),
        title: 'Completed Expense Recorded',
        message: `Completed Expense ${newExp.expenseId} (₦${newExp.amount.toLocaleString()}) recorded.`,
        type: 'system',
        read: false,
        expenseId: newExp.expenseId,
      };
      const updatedNotifs = [newNotif, ...notifications];
      setNotifications(updatedNotifs);
      saveLocalNotifications(updatedNotifs);
    }

    // Auto-log WhatsApp message for MD approval request
    if (!isCompleted) {
      const waMsg = generateApprovalWhatsAppMessage(newExp, summary.liveBalance);
      logWhatsAppMessage({
        recipient: 'MR. UBONG UDOBONG, MD',
        messageType: 'Approval Request',
        expenseId: newExp.expenseId,
        message: waMsg,
      });
    }

    // POST to GAS Web App if connected
    if (settings.webAppUrl) {
      postToGasBackend(settings.webAppUrl, {
        action: 'saveExpense',
        data: newExp,
      }).then(() => performSync(true));
    }

    // ONLY open approval message copy modal for Expense Requests (NOT completed expenses)
    if (!isCompleted) {
      setSelectedApprovalMsgExpenseId(newExp.expenseId || newExp.id);
    }
  };

  const handleReimburse = (reimbursementId: string) => {
    const targetReimb = reimbursements.find((r) => r.id === reimbursementId);
    if (!targetReimb) return;

    // 1. Mark reimbursement as Reimbursed
    const updatedReimbs = reimbursements.map((r) => {
      if (r.id === reimbursementId) {
        return {
          ...r,
          status: 'Reimbursed' as const,
          reimbursedAt: new Date().toISOString(),
        };
      }
      return r;
    });
    setReimbursements(updatedReimbs);
    saveLocalReimbursements(updatedReimbs);

    // 2. Mark expense paymentStatus as Paid (which automatically reduces Live Balance!)
    const updatedExpenses = expenses.map((exp) => {
      if (exp.expenseId === targetReimb.expenseId || exp.id === targetReimb.expenseRecordId) {
        return {
          ...exp,
          paymentStatus: 'Paid' as const,
          updatedAt: new Date().toISOString(),
        };
      }
      return exp;
    });
    setExpenses(updatedExpenses);
    saveLocalExpenses(updatedExpenses);

    // 3. Add notification
    const newNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      date: new Date().toISOString(),
      title: 'Reimbursement Paid',
      message: `Reimbursement of ₦${targetReimb.amount.toLocaleString()} paid to ${targetReimb.person} for expense ${targetReimb.expenseId}. Live Balance updated.`,
      type: 'payment',
      read: false,
      expenseId: targetReimb.expenseId,
    };
    const updatedNotifs = [newNotif, ...notifications];
    setNotifications(updatedNotifs);
    saveLocalNotifications(updatedNotifs);

    // Auto-log WhatsApp Reimbursement notification
    const waReimbMsg = `*REIMBURSEMENT PAYMENT CONFIRMED*\n\n*RECIPIENT:* ${targetReimb.person}\n*EXPENSE ID:* ${targetReimb.expenseId}\n*AMOUNT:* ₦${Number(targetReimb.amount).toLocaleString('en-NG')}\n*PURPOSE:* ${targetReimb.reason}\n\nReimbursement payment processed successfully from company Live Balance.\n\n---\n*PRUDENZ ARCHIBONG*\n*FINANCE/ADMIN OFFICER*`;
    logWhatsAppMessage({
      recipient: targetReimb.person,
      messageType: 'Reimbursement',
      expenseId: targetReimb.expenseId,
      message: waReimbMsg,
    });

    if (settings.webAppUrl) {
      postToGasBackend(settings.webAppUrl, {
        action: 'reimburseExpense',
        data: targetReimb,
      }).then(() => performSync(true));
    }
  };

  const handleMarkAsPaid = (expenseId: string) => {
    const target = String(expenseId).trim().toLowerCase();
    const targetClean = target.replace(/[^a-z0-9]/g, '');
    const normKey = String(expenseId).toUpperCase().replace(/[^A-Z0-9]/g, '');

    // 1. Find target expense in current expenses
    const targetExp = expensesRef.current.find((exp) => {
      const eId = String(exp.expenseId || '').trim().toLowerCase();
      const id = String(exp.id || '').trim().toLowerCase();
      const eIdClean = eId.replace(/[^a-z0-9]/g, '');
      const idClean = id.replace(/[^a-z0-9]/g, '');
      const expNormKey = String(exp.expenseId || exp.id || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

      return (
        eId === target ||
        id === target ||
        (targetClean.length > 0 && (eIdClean === targetClean || idClean === targetClean)) ||
        expNormKey === normKey
      );
    });

    const expCode = targetExp?.expenseId || expenseId;
    const expCodeNormKey = String(expCode).toUpperCase().replace(/[^A-Z0-9]/g, '');

    const isApproved =
      targetExp?.approvalStatus === 'Approved' ||
      targetExp?.approvalStatus?.toLowerCase().includes('approve') ||
      statusHistoryRef.current[normKey] === 'Approved' ||
      statusHistoryRef.current[expCodeNormKey] === 'Approved';

    const isDeclined =
      targetExp?.approvalStatus === 'Declined' ||
      targetExp?.approvalStatus?.toLowerCase().includes('declin') ||
      statusHistoryRef.current[normKey] === 'Declined' ||
      statusHistoryRef.current[expCodeNormKey] === 'Declined';

    if (!isApproved) {
      const reasonMsg = isDeclined
        ? `Payment rejected: Expense ${expCode} was declined by Managing Director in Form Responses 1.`
        : `Payment rejected: Expense ${expCode} does not have an Approved response in Form Responses 1. Approval is required before payment.`;
      alert(reasonMsg);
      return;
    }

    // 2. Update accounting records
    const todayDateStr = new Date().toISOString().split('T')[0];
    const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    const updated = expensesRef.current.map((exp) => {
      const eId = String(exp.expenseId || '').trim().toLowerCase();
      const id = String(exp.id || '').trim().toLowerCase();
      const eIdClean = eId.replace(/[^a-z0-9]/g, '');
      const idClean = id.replace(/[^a-z0-9]/g, '');
      const expNormKey = String(exp.expenseId || exp.id || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

      if (
        eId === target ||
        id === target ||
        (targetClean.length > 0 && (eIdClean === targetClean || idClean === targetClean)) ||
        expNormKey === normKey ||
        expNormKey === expCodeNormKey
      ) {
        return {
          ...exp,
          approvalStatus: 'Approved' as const,
          paymentStatus: 'Paid' as const,
          date: exp.date || todayDateStr,
          time: exp.time || nowTimeStr,
          updatedAt: new Date().toISOString(),
        };
      }
      return exp;
    });

    setExpenses(updated);
    expensesRef.current = updated;
    saveLocalExpenses(updated);

    const paidExp = updated.find((exp) => {
      const eIdClean = String(exp.expenseId || '').replace(/[^a-z0-9]/g, '').toLowerCase();
      const idClean = String(exp.id || '').replace(/[^a-z0-9]/g, '').toLowerCase();
      return eIdClean === targetClean || idClean === targetClean || String(exp.expenseId).toUpperCase().replace(/[^A-Z0-9]/g, '') === expCodeNormKey;
    });

    const paidAmount = paidExp ? Number(paidExp.amount) : 0;
    const paidExpCode = paidExp?.expenseId || expCode;

    // Create Notification
    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      date: new Date().toISOString(),
      title: 'Payment Successful',
      message: `Expense ${paidExpCode} (₦${paidAmount.toLocaleString()}) marked as Paid. Accounting records & Live Balance updated.`,
      type: 'payment',
      read: false,
      expenseId: paidExpCode,
    };
    const updatedNotifs = [notif, ...notifications];
    setNotifications(updatedNotifs);
    saveLocalNotifications(updatedNotifs);

    // POST to GAS Web App (markPaid action will update Expenses sheet & rebuild ledger)
    if (settings.webAppUrl) {
      postToGasBackend(settings.webAppUrl, {
        action: 'markPaid',
        expenseId: paidExpCode,
      }).then(() => performSync(true));
    }
  };

  const handleDeleteExpense = (idOrIds: string | string[]) => {
    const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
    const idSet = new Set(ids);

    const matchingExpIds = new Set<string>();
    expenses.forEach(e => {
      if (idSet.has(e.id) || idSet.has(e.expenseId)) {
        matchingExpIds.add(e.id);
        matchingExpIds.add(e.expenseId);
      }
    });

    setExpenses(prev => prev.filter(e => !matchingExpIds.has(e.id) && !matchingExpIds.has(e.expenseId)));
    setNotifications(prev => prev.filter(n => !n.expenseId || (!matchingExpIds.has(n.expenseId) && !matchingExpIds.has(n.id))));

    if (settings.webAppUrl) {
      ids.forEach(id => {
        const targetExp = expenses.find(e => e.id === id || e.expenseId === id);
        const expIdStr = targetExp?.expenseId || id;
        postToGasBackend(settings.webAppUrl, {
          action: 'deleteExpense',
          expenseId: expIdStr,
        }).then(() => performSync(true));
      });
    }
  };

  // Handlers for Funds Received
  const handleSaveFund = (fundData: Partial<FundsReceived>) => {
    let updated: FundsReceived[];
    const currentFunds = fundsRef.current;
    
    // Check if fund already exists by ID or reference
    const targetId = fundData.id ? String(fundData.id).trim().toLowerCase() : '';
    const targetRef = fundData.reference ? String(fundData.reference).trim().toLowerCase() : '';

    const existingIndex = currentFunds.findIndex((f) => {
      const fId = String(f.id).trim().toLowerCase();
      const fRef = String(f.reference).trim().toLowerCase();
      if (targetId && fId === targetId) return true;
      if (targetRef && fRef === targetRef) return true;
      return false;
    });

    if (existingIndex !== -1) {
      const existingFund = currentFunds[existingIndex];
      let finalRef = fundData.reference?.trim() || existingFund?.reference || '';
      if (fundData.reference && isReferenceTaken(fundData.reference, expensesRef.current, currentFunds, existingFund.id)) {
        finalRef = generateUniqueFundReference(currentFunds, expensesRef.current);
      }

      const updatedFund: FundsReceived = {
        ...existingFund,
        date: fundData.date || existingFund.date,
        source: fundData.source || existingFund.source,
        reference: finalRef,
        amount: fundData.amount !== undefined ? Number(fundData.amount) : existingFund.amount,
        notes: fundData.notes !== undefined ? fundData.notes : existingFund.notes,
      };

      updated = [...currentFunds];
      updated[existingIndex] = updatedFund;
    } else {
      let finalRef = fundData.reference?.trim();
      if (!finalRef || isReferenceTaken(finalRef, expensesRef.current, currentFunds)) {
        finalRef = generateUniqueFundReference(currentFunds, expensesRef.current);
      }

      const currentTimeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
      const newFund: FundsReceived = {
        id: `fund-${Date.now()}`,
        date: fundData.date || new Date().toISOString().split('T')[0],
        time: fundData.time || currentTimeStr,
        source: fundData.source || 'General Inflow',
        reference: finalRef,
        amount: Number(fundData.amount) || 0,
        notes: fundData.notes || '',
        createdAt: new Date().toISOString(),
      };
      updated = [newFund, ...currentFunds];
    }

    setFunds(updated);
    fundsRef.current = updated;
    saveLocalFunds(updated);

    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      date: new Date().toISOString(),
      title: fundData.id ? 'Funds Received Entry Updated' : 'Funds Received Added',
      message: `₦${Number(fundData.amount || 0).toLocaleString()} received from ${fundData.source || 'General Inflow'}. Live balance updated.`,
      type: 'funds',
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);

    if (settings.webAppUrl) {
      postToGasBackend(settings.webAppUrl, {
        action: 'saveFunds',
        data: fundData.id ? fundData : updated[0],
      }).then(() => performSync(true));
    }
  };

  const handleDeleteFund = (idOrIds: string | string[]) => {
    const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
    const idSet = new Set(ids);
    setFunds(prev => prev.filter((f) => !idSet.has(f.id)));

    if (settings.webAppUrl) {
      ids.forEach(id => {
        postToGasBackend(settings.webAppUrl, {
          action: 'deleteFund',
          fundId: id,
        }).then(() => performSync(true));
      });
    }
  };

  // Handlers for Categories
  const handleSaveCategory = (catData: Partial<Category> & { oldName?: string }) => {
    if (!catData.name || !catData.name.trim()) return;
    const trimmedName = catData.name.trim();

    const existingIndex = categories.findIndex((c) => 
      (c.id && catData.id && c.id === catData.id) || 
      (c.name && c.name.toLowerCase() === trimmedName.toLowerCase())
    );

    let oldName = '';
    let updated: Category[];

    if (existingIndex >= 0) {
      const existing = categories[existingIndex];
      oldName = existing.name;
      updated = [...categories];
      const catId = existing.id || catData.id || `cat-${Date.now()}`;
      updated[existingIndex] = {
        id: catId,
        name: trimmedName,
        description: catData.description ? catData.description.trim() : '',
      };

      if (oldName && oldName !== trimmedName) {
        setExpenses((prev) => {
          const updatedExp = prev.map((exp) => 
            exp.category === oldName ? { ...exp, category: trimmedName } : exp
          );
          saveLocalExpenses(updatedExp);
          return updatedExp;
        });
        catData.oldName = oldName;
      }
    } else {
      const newCat: Category = {
        id: catData.id || `cat-${Date.now()}`,
        name: trimmedName,
        description: catData.description ? catData.description.trim() : '',
      };
      updated = [...categories, newCat];
    }

    setCategories(updated);
    saveLocalCategories(updated);

    if (settings.webAppUrl) {
      postToGasBackend(settings.webAppUrl, {
        action: 'saveCategory',
        data: {
          id: catData.id || (existingIndex >= 0 ? categories[existingIndex].id : undefined),
          name: trimmedName,
          description: catData.description ? catData.description.trim() : '',
          oldName: catData.oldName || oldName,
        },
      }).then(() => performSync());
    }
  };

  const handleDeleteCategory = (id: string) => {
    const updated = categories.filter((c) => c.id !== id);
    setCategories(updated);
    saveLocalCategories(updated);
    if (settings.webAppUrl) {
      postToGasBackend(settings.webAppUrl, {
        action: 'deleteCategory',
        categoryId: id,
      }).then(() => performSync());
    }
  };

  // Notification actions
  const handleMarkAllNotifsRead = () => {
    setNotifications(notifications.map((n) => ({ ...n, read: true })));
  };

  const handleClearAllNotifs = () => {
    setNotifications([]);
  };

  const handleDeleteNotifications = (idOrIds?: string | string[]) => {
    if (!idOrIds) {
      setNotifications([]);
      if (settings.webAppUrl) {
        postToGasBackend(settings.webAppUrl, { action: 'clearNotifications' }).then(() => performSync(true));
      }
      return;
    }
    const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
    const idSet = new Set(ids);
    setNotifications(prev => prev.filter((n) => !idSet.has(n.id)));

    if (settings.webAppUrl) {
      ids.forEach(id => {
        postToGasBackend(settings.webAppUrl, {
          action: 'deleteNotification',
          notifId: id,
        }).then(() => performSync(true));
      });
    }
  };

  const handleSelectNotif = (expenseId?: string) => {
    if (expenseId) {
      const target = String(expenseId).trim().toLowerCase();
      const targetClean = target.replace(/[^a-z0-9]/g, '');
      const foundExp = expenses.find((e) => {
        const k1 = String(e.expenseId || '').trim().toLowerCase();
        const k2 = String(e.id || '').trim().toLowerCase();
        const c1 = k1.replace(/[^a-z0-9]/g, '');
        const c2 = k2.replace(/[^a-z0-9]/g, '');
        return k1 === target || k2 === target || (targetClean.length > 0 && (c1 === targetClean || c2 === targetClean));
      });
      if (foundExp) {
        setSelectedNotifExpenseId(foundExp.expenseId || foundExp.id);
      } else {
        setSelectedNotifExpenseId(expenseId);
        setSearchQuery('');
        setHighlightedExpenseId(expenseId);
        setCurrentTab('expenses');
      }
      // Force sync to ensure freshest data from Google Sheets backend
      if (settings.webAppUrl) {
        performSync(true);
      }
    }
  };

  const handleCloseNotifModal = () => {
    if (selectedNotifExpenseId) {
      const targetKey = String(selectedNotifExpenseId).trim().toLowerCase();
      const cleanKey = targetKey.replace(/[^a-z0-9]/g, '');

      const targetExp = expenses.find((e) => {
        const eId = String(e.expenseId || '').trim().toLowerCase();
        const id = String(e.id || '').trim().toLowerCase();
        return eId === targetKey || id === targetKey || (cleanKey.length > 0 && eId.replace(/[^a-z0-9]/g, '') === cleanKey);
      });

      if (targetExp && targetExp.approvalStatus === 'Declined') {
        markDeclinedAsViewed(targetExp.expenseId || targetExp.id);
      } else {
        markDeclinedAsViewed(String(selectedNotifExpenseId));
      }

      const updatedNotifs = notifications.map((n) => {
        const notifExpKey = String(n.expenseId || '').trim().toLowerCase();
        const notifCleanKey = notifExpKey.replace(/[^a-z0-9]/g, '');
        if (notifExpKey === targetKey || (cleanKey.length > 0 && notifCleanKey === cleanKey)) {
          return { ...n, read: true };
        }
        return n;
      });

      setNotifications(updatedNotifs);
      saveLocalNotifications(updatedNotifs);
    }
    setSelectedNotifExpenseId(null);
  };

  if (!isAuthenticated) {
    return <LoginScreen settings={settings} onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="flex h-screen bg-slate-100 font-sans text-slate-900 antialiased overflow-hidden">
      {/* Sidebar Navigation */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        settings={settings}
        awaitingReimbursementCount={awaitingReimbursementCount}
        approvedCount={approvedCount}
        declinedCount={declinedCount}
        onLogout={handleLogout}
        isSyncing={isSyncing}
        onManualSync={() => performSync(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <Header
          settings={settings}
          liveBalance={summary.liveBalance}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onOpenNewExpense={() => { setCurrentTab('expenses'); setIsCreatingNewExpense(true); }}
          onOpenAddFunds={() => setCurrentTab('funds')}
          onManualSync={() => performSync(true)}
          isSyncing={isSyncing}
        />

        {/* View Switcher Container */}
        <main className="flex-1 overflow-y-auto p-6">
          {currentTab === 'dashboard' && (
            <DashboardView
              expenses={expenses}
              funds={funds}
              categories={categories}
              settings={settings}
              summary={summary}
              reimbursements={reimbursements}
              onOpenNewExpense={() => { setCurrentTab('expenses'); setIsCompletedEntryMode(false); setIsCreatingNewExpense(true); }}
              onOpenAddFunds={() => { setCurrentTab('funds'); setIsCreatingNewFund(true); }}
              onOpenRecordCompletedExpense={() => { setCurrentTab('expenses'); setIsCompletedEntryMode(true); setIsCreatingNewExpense(true); }}
              onCopyApprovalMsg={(exp) => setSelectedApprovalMsgExpenseId(exp.expenseId || exp.id)}
              onMarkAsPaid={handleMarkAsPaid}
              onNavigateTab={(tab) => setCurrentTab(tab)}
              onManualSync={() => performSync(true)}
              isSyncing={isSyncing}
            />
          )}

          {currentTab === 'expenses' && (
            <ExpenseManagementView
              expenses={expenses}
              categories={categories}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              onSaveExpense={handleSaveExpense}
              onSaveFund={handleSaveFund}
              onCopyApprovalMsg={(exp) => setSelectedApprovalMsgExpenseId(exp.expenseId || exp.id)}
              onMarkAsPaid={handleMarkAsPaid}
              onDeleteExpense={handleDeleteExpense}
              isCreatingNew={isCreatingNewExpense}
              setIsCreatingNew={setIsCreatingNewExpense}
              initialIsCompletedEntryMode={isCompletedEntryMode}
              hasValidUrl={!!settings.webAppUrl && settings.webAppUrl.startsWith('http')}
              highlightedExpenseId={highlightedExpenseId}
              onClearHighlight={() => setHighlightedExpenseId(null)}
            />
          )}

          {currentTab === 'approval_center' && (
            <ApprovalCenterView
              expenses={expenses}
              formResponses={formResponsesRecords}
              settings={settings}
              onMarkAsPaid={handleMarkAsPaid}
              onRefresh={() => performSync(true)}
              isSyncing={isSyncing}
              onClearDeclined={handleClearDeclined}
              clearedDeclinedIds={clearedDeclinedIds}
              onMarkDeclinedAsViewed={markDeclinedAsViewed}
            />
          )}

          {currentTab === 'approval_history' && (
            <ApprovalHistoryView
              expenses={expenses}
            />
          )}

          {currentTab === 'reimbursements' && (
            <ReimbursementsView
              reimbursements={reimbursements}
              onReimburse={handleReimburse}
              onDeleteReimbursement={handleDeleteReimbursement}
            />
          )}

          {currentTab === 'whatsapp_history' && (
            <WhatsAppHistoryView
              logs={whatsappLogs}
              onDeleteLog={handleDeleteWhatsAppLog}
            />
          )}

          {currentTab === 'funds' && (
            <FundsReceivedView
              funds={funds}
              expenses={expenses}
              liveBalance={summary.liveBalance}
              onSaveFund={handleSaveFund}
              onDeleteFund={handleDeleteFund}
              autoOpenAddModal={isCreatingNewFund}
              setAutoOpenAddModal={setIsCreatingNewFund}
            />
          )}

          {currentTab === 'reports' && (
            <ReportsView
              expenses={expenses}
              funds={funds}
              categories={categories}
              summary={summary}
              reimbursements={reimbursements}
              settings={settings}
              onSaveSettings={setSettings}
            />
          )}

          {currentTab === 'categories' && (
            <CategoriesView
              categories={categories}
              onSaveCategory={handleSaveCategory}
              onDeleteCategory={handleDeleteCategory}
            />
          )}

          {currentTab === 'settings' && (
            <SettingsView
              settings={settings}
              onSaveSettings={setSettings}
              onTestConnection={() => performSync(true)}
              onClearDemoData={handleClearDemoData}
              isSyncing={isSyncing}
            />
          )}
        </main>
      </div>

      {/* WhatsApp Copy Approval Message Modal */}
      {activeApprovalMsgExpense && (
        <ApprovalMessageModal
          expense={activeApprovalMsgExpense}
          balance={summary.liveBalance}
          onClose={() => setSelectedApprovalMsgExpenseId(null)}
        />
      )}

      {/* Approval Notification Pop-up Modal */}
      {activeNotifExpense && (
        <NotificationDetailModal
          expense={activeNotifExpense}
          currencySymbol={settings.currencySymbol}
          onClose={() => setSelectedNotifExpenseId(null)}
          onMarkAsPaid={handleMarkAsPaid}
        />
      )}
    </div>
  );
}
