"use client";

import React, { useState, useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { useEmployees } from "@/hooks/useEmployees";
import { useFinancials, type DealRecord } from "@/hooks/useFinancials";
import { Search, X } from "lucide-react";
import { Banner, FullPageSpinner, ResponsiveTableWrapper, TableRow, TableCell } from "@/components/admin/AdminShared";
import { SelectPill, SelectOption } from "@/app/admin/SelectPill";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { formatBusinessDate, resolveRange, RANGE_LABELS, type RangeKey } from "@/lib/dates";

export default function ClosedDealsPage() {
  const { role, loading: authLoading } = useAuth();
  useProtectedRoute(["admin"]);
  const isAdmin = role === "admin";
  
  const [rangeKey, setRangeKey] = useState<RangeKey>("MONTH");
  const range = useMemo(() => resolveRange(rangeKey), [rangeKey]);

  const { deals, loading: finLoading, error: finError } = useFinancials(range, isAdmin);
  const { employees, error: empError } = useEmployees(isAdmin);

  const [searchQuery, setSearchQuery] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("ALL");
  const [campaignFilter, setCampaignFilter] = useState("ALL");
  const [selectedDeal, setSelectedDeal] = useState<DealRecord | null>(null);

  const campaigns = useMemo(() => {
    const map = new Map<string, string>();
    deals.forEach((d) => {
      if (d.campaignId) {
        map.set(d.campaignId, d.customer?.name || "Unknown");
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [deals]);

  const visibleDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deals.filter((deal) => {
      if (employeeFilter !== "ALL" && deal.userId !== employeeFilter) return false;
      if (campaignFilter !== "ALL" && deal.campaignId !== campaignFilter) return false;
      if (q) {
        const hay = [deal.customer?.name, deal.customer?.email, deal.customer?.phone]
          .filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [deals, searchQuery, employeeFilter, campaignFilter]);

  const employeeName = (uid?: string | null) => employees.find((e) => e.uid === uid)?.name;

  if (authLoading || finLoading) return <FullPageSpinner />;

  return (
    <div className="page-enter flex flex-col min-h-screen bg-background p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Closed Deals</h1>
        <p className="text-sm text-slate-500">View and analyze won deals across the organization.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm justify-between items-center">
        <div className="relative flex-1 w-full lg:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
          <input
            type="search"
            placeholder="Search customer name, email, or phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-primary outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <SelectPill label="Period" value={rangeKey} onChange={(v) => setRangeKey(v as RangeKey)}>
            {(Object.keys(RANGE_LABELS) as RangeKey[]).map((key) => (
              <SelectOption key={key} value={key}>{RANGE_LABELS[key]}</SelectOption>
            ))}
          </SelectPill>
          <SelectPill label="Employee" value={employeeFilter} onChange={setEmployeeFilter}>
            <SelectOption value="ALL">All employees</SelectOption>
            {employees.map((emp) => (
              <SelectOption key={emp.uid} value={emp.uid}>{emp.name}</SelectOption>
            ))}
          </SelectPill>
          {campaigns.length > 0 && (
            <SelectPill label="Campaign" value={campaignFilter} onChange={setCampaignFilter}>
              <SelectOption value="ALL">All campaigns</SelectOption>
              {campaigns.map((c) => (
                <SelectOption key={c.id} value={c.id}>{c.name}</SelectOption>
              ))}
            </SelectPill>
          )}
        </div>
      </div>

      {(finError || empError) && (
        <div className="space-y-2">
          {finError && <Banner tone="error" text={finError} />}
          {empError && <Banner tone="error" text={empError} />}
        </div>
      )}

      <ResponsiveTableWrapper minWidth={820}>
        <table className="w-full text-sm text-slate-900">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold">
            <tr>
              <th className="px-4 py-3 text-left">Customer</th>
              <th className="px-4 py-3 text-left">Contact</th>
              <th className="px-4 py-3 text-left">Sold</th>
              <th className="px-4 py-3 text-left">Closed by</th>
              <th className="px-4 py-3 text-right">Revenue</th>
              <th className="px-4 py-3 text-right">Payable</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {visibleDeals.map((deal) => {
              return (
                <TableRow key={deal.id} onClick={() => setSelectedDeal(deal)}>
                  <TableCell>
                    <div className="font-semibold text-slate-900">{deal.customer?.name || "Unknown"}</div>
                    <div className="text-xs text-slate-500">{deal.campaignId ? `Campaign: ${deal.campaignId}` : "Organic"}</div>
                  </TableCell>
                  <TableCell>
                    {deal.customer?.email && <div>{deal.customer.email}</div>}
                    {deal.customer?.phone && <div className="text-slate-500">{formatPhone(deal.customer.phone)}</div>}
                  </TableCell>
                  <TableCell>{formatBusinessDate(deal.dealDate ?? deal.enteredAt)}</TableCell>
                  <TableCell>{employeeName(deal.userId) || "Unknown"}</TableCell>
                  <TableCell numeric tone="positive">{formatMoney(deal.amountReceived)}</TableCell>
                  <TableCell numeric>{formatMoney(deal.payableAmount)}</TableCell>
                </TableRow>
              );
            })}
            {visibleDeals.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No deals match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ResponsiveTableWrapper>
      {selectedDeal && (
        <DealDetailModal
          deal={selectedDeal}
          employeeName={employeeName(selectedDeal.userId)}
          onClose={() => setSelectedDeal(null)}
        />
      )}
    </div>
  );
}

export interface DealDetailModalProps {
  deal: DealRecord;
  employeeName: string | undefined;
  onClose: () => void;
}

export function DealDetailModal({ deal, employeeName, onClose }: DealDetailModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 sm:p-6">
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} aria-hidden />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white p-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Deal Record</span>
            <h2 className="text-2xl font-bold text-slate-900 mt-1">{deal.customer?.name || "Customer Detail"}</h2>
            <p className="text-xs text-slate-500 mt-1">Closed by: <span className="font-semibold text-slate-700">{employeeName || "Unknown"}</span></p>
          </div>
          <button onClick={onClose} className="rounded-full p-2 hover:bg-slate-100 transition-colors">
            <X size={20} className="text-slate-500" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
          {/* Financials Strip */}
          <div className="grid grid-cols-3 gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div>
              <p className="text-xs text-slate-500 font-semibold uppercase">Revenue</p>
              <p className="text-lg font-bold text-emerald-600 mt-1">{formatMoney(deal.amountReceived)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 font-semibold uppercase">Payable</p>
              <p className="text-lg font-bold text-slate-900 mt-1">{formatMoney(deal.payableAmount)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 font-semibold uppercase">Net Profit</p>
              <p className="text-lg font-bold text-indigo-600 mt-1">{formatMoney(deal.profit)}</p>
            </div>
          </div>

          {/* Customer Details */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-semibold text-slate-900 text-sm border-b border-slate-100 pb-2">Customer & Campaign Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-600">
              <div>
                <p className="text-xs text-slate-400 font-medium">Phone</p>
                <p className="text-slate-900 mt-0.5">{deal.customer?.phone ? formatPhone(deal.customer.phone) : "N/A"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">Email</p>
                <p className="text-slate-900 mt-0.5">{deal.customer?.email || "N/A"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">CNIC</p>
                <p className="text-slate-900 mt-0.5">{deal.customer?.cnic || "N/A"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">City / Address</p>
                <p className="text-slate-900 mt-0.5">
                  {deal.customer?.city || deal.customer?.address 
                    ? [deal.customer.city, deal.customer.address].filter(Boolean).join(", ") 
                    : "N/A"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">Campaign</p>
                <p className="text-slate-900 mt-0.5">{deal.campaignName || "Organic / None"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">Closed Date</p>
                <p className="text-slate-900 mt-0.5">{deal.dealDate ? formatBusinessDate(deal.dealDate) : deal.enteredAt ? formatBusinessDate(deal.enteredAt) : "N/A"}</p>
              </div>
            </div>
          </div>

          {/* Service & Notes */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-semibold text-slate-900 text-sm border-b border-slate-100 pb-2">Deal Specifications</h3>
            <div className="space-y-3 text-sm text-slate-600">
              <div>
                <p className="text-xs text-slate-400 font-medium">Service Description</p>
                <p className="text-slate-900 mt-0.5 whitespace-pre-wrap">{deal.serviceDescription || "N/A"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">Payment Method</p>
                <p className="text-slate-900 mt-0.5 capitalize">{deal.paymentMethod?.replace(/_/g, " ").toLowerCase() || "N/A"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">Notes</p>
                <p className="text-slate-900 mt-0.5 whitespace-pre-wrap">{deal.notes || "No notes provided."}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

