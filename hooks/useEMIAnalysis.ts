import { useState, useEffect, useCallback } from 'react';
import { getEMIRecord, getEMIPayments, getEMIFees, getEMIRecords, EMIRecord, EMIPayment, EMIFee } from '../services/emitracker/EMIEngine';
import { computeEMIAnalysis, EMIAnalysis } from '../services/emitracker/EMIAnalysisEngine';
import { getDatabase } from '../services/database';

export function useEMIAnalysis(emiId: number) {
  const [record, setRecord] = useState<EMIRecord | null>(null);
  const [fees, setFees] = useState<EMIFee[]>([]);
  const [payments, setPayments] = useState<EMIPayment[]>([]);
  const [analysis, setAnalysis] = useState<EMIAnalysis | null>(null);
  const [monthlyIncome, setMonthlyIncome] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!emiId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const db = getDatabase();
      let income: number | null = null;

      if (db) {
        try {
          const profile = await db.getFirstAsync<{ monthly_salary: number; last_known_salary: number }>(
            'SELECT monthly_salary, last_known_salary FROM salary_profile ORDER BY id DESC LIMIT 1'
          );
          if (profile) {
            income = profile.monthly_salary > 0 ? profile.monthly_salary : (profile.last_known_salary > 0 ? profile.last_known_salary : null);
          }
        } catch (_e) {
          // salary profile might be empty or table not initialized yet
        }
      }

      const [rec, feeList, payList, allRecords] = await Promise.all([
        getEMIRecord(emiId),
        getEMIFees(emiId),
        getEMIPayments(emiId),
        getEMIRecords(),
      ]);

      const allActiveObligations = allRecords
        .filter((r) => r.status === 'active')
        .reduce((sum, r) => sum + r.emi_amount, 0);

      setRecord(rec);
      setFees(feeList);
      setPayments(payList);
      setMonthlyIncome(income);

      if (rec) {
        const computed = computeEMIAnalysis(rec, feeList, income, allActiveObligations);
        setAnalysis(computed);
      } else {
        setAnalysis(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load EMI analysis');
    } finally {
      setLoading(false);
    }
  }, [emiId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    record,
    fees,
    payments,
    analysis,
    monthlyIncome,
    loading,
    error,
    reload: loadData,
  };
}
