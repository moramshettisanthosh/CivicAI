import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Building2, Loader2, Plus, RefreshCw, Users } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useAuth } from '../context/AuthContext';
import {
  createDepartment,
  createOfficer,
  listAllComplaints,
  listDepartments,
  listOfficers,
  seedStandardDepartments,
} from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import type { Complaint, Department, Officer } from '../types/civic';

interface DepartmentsPageProps {
  onNavigate: (path: string) => void;
}

export function DepartmentsPage({ onNavigate }: DepartmentsPageProps) {
  const { user, profile, authReady, isAdmin } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(false);

  // Add Department form
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptEmail, setDeptEmail] = useState('');
  const [addingDept, setAddingDept] = useState(false);

  // Add Officer form
  const [offName, setOffName] = useState('');
  const [offDesig, setOffDesig] = useState('');
  const [offDeptId, setOffDeptId] = useState('');
  const [offEmail, setOffEmail] = useState('');
  const [offWard, setOffWard] = useState('');
  const [addingOff, setAddingOff] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [depts, offs, cmps] = await Promise.all([
        listDepartments(),
        listOfficers(),
        listAllComplaints(),
      ]);
      setDepartments(depts);
      setOfficers(offs);
      setComplaints(cmps);
      if (depts.length > 0 && !offDeptId) {
        setOffDeptId(depts[0].id);
      }
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [offDeptId]);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;
    void loadData();
  }, [authReady, user, isAdmin, loadData]);

  const deptCounts = useMemo(() => {
    const map: Record<string, { total: number; open: number; resolved: number }> = {};
    for (const c of complaints) {
      const key = c.department || 'Unassigned';
      if (!map[key]) map[key] = { total: 0, open: 0, resolved: 0 };
      map[key].total += 1;
      if (c.status === 'Resolved') map[key].resolved += 1;
      else if (c.status !== 'Rejected') map[key].open += 1;
    }
    return map;
  }, [complaints]);

  const officerCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of complaints) {
      if (c.assignedOfficerId && c.status !== 'Resolved' && c.status !== 'Rejected') {
        map[c.assignedOfficerId] = (map[c.assignedOfficerId] || 0) + 1;
      }
    }
    return map;
  }, [complaints]);

  const handleSeedDefaults = async () => {
    if (!user) return;
    setInitializing(true);
    setError(null);
    setNotice(null);
    try {
      const count = await seedStandardDepartments(
        user.uid,
        profile?.displayName || user.displayName || 'Authority Admin',
      );
      setNotice(`Initialized ${count} standard municipal departments.`);
      await loadData();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setInitializing(false);
    }
  };

  const handleAddDepartment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || deptName.trim().length < 2 || deptCode.trim().length < 2) return;
    setAddingDept(true);
    setError(null);
    setNotice(null);
    try {
      await createDepartment({
        name: deptName,
        code: deptCode,
        description: deptDesc,
        contactEmail: deptEmail,
        authorityId: user.uid,
        authorityName: profile?.displayName || user.displayName || 'Authority Admin',
      });
      setDeptName('');
      setDeptCode('');
      setDeptDesc('');
      setDeptEmail('');
      setNotice('Department created and recorded in audit log.');
      await loadData();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setAddingDept(false);
    }
  };

  const handleAddOfficer = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !offName.trim() || !offDesig.trim()) return;
    const dept = departments.find((d) => d.id === offDeptId);
    if (!dept) {
      setError('Select or create a department first before adding an officer.');
      return;
    }
    setAddingOff(true);
    setError(null);
    setNotice(null);
    try {
      await createOfficer({
        fullName: offName,
        designation: offDesig,
        departmentId: dept.id,
        departmentName: dept.name,
        email: offEmail,
        wardCoverage: offWard,
        authorityId: user.uid,
        authorityName: profile?.displayName || user.displayName || 'Authority Admin',
      });
      setOffName('');
      setOffDesig('');
      setOffEmail('');
      setOffWard('');
      setNotice('Officer added to department roster.');
      await loadData();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setAddingOff(false);
    }
  };

  return (
    <WorkspaceShell
      route={{ page: 'authority-departments' }}
      onNavigate={onNavigate}
      breadcrumb="Authority Console / Organization"
      title="Departments & Officers"
      actionButton={
        <div className="flex items-center gap-2">
          {departments.length === 0 && (
            <button
              type="button"
              disabled={initializing}
              onClick={handleSeedDefaults}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {initializing && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>Initialize 6 Standard Departments</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            className="p-2 text-slate-600 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh departments and officers"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      }
    >
      {notice && (
        <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Departments Table */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-700" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Municipal Departments</h2>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {departments.length} active
            </span>
          </div>
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : departments.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">No departments configured yet</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Click &ldquo;Initialize 6 Standard Departments&rdquo; to populate Roads, Sanitation,
                Water Supply, Drainage, Street Lighting, and General Municipal Services.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                    <th className="py-3 px-6">Department</th>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Open</th>
                    <th className="py-3 px-6 text-right">Resolved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departments.map((d) => {
                    const stats = deptCounts[d.name] || { total: 0, open: 0, resolved: 0 };
                    return (
                      <tr key={d.id}>
                        <td className="py-3.5 px-6">
                          <p className="text-sm font-semibold text-slate-900">{d.name}</p>
                          {d.description && (
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                              {d.description}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600">{d.code}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          {stats.total}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-700">
                          {stats.open}
                        </td>
                        <td className="py-3.5 px-6 text-right font-mono tabular-nums text-emerald-700">
                          {stats.resolved}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Add Department Form */}
        <form
          onSubmit={handleAddDepartment}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-blue-700" aria-hidden="true" />
            Add New Department
          </h3>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="Department name"
              className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
            <input
              type="text"
              required
              maxLength={20}
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
              placeholder="CODE"
              className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <input
            type="text"
            value={deptDesc}
            onChange={(e) => setDeptDesc(e.target.value)}
            placeholder="Brief responsibility scope (optional)"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
          <input
            type="email"
            value={deptEmail}
            onChange={(e) => setDeptEmail(e.target.value)}
            placeholder="Contact email (optional)"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
          <button
            type="submit"
            disabled={addingDept}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {addingDept && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            Create Department
          </button>
        </form>
      </div>

      {/* Officers Section */}
      <div className="grid lg:grid-cols-12 gap-6 items-start mt-8">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-700" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Department Officers</h2>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {officers.length} officers
            </span>
          </div>
          {officers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No officers registered yet. Add field engineers or inspectors to assign complaints directly.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                    <th className="py-3 px-6">Officer</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Ward Coverage</th>
                    <th className="py-3 px-6 text-right">Active Tickets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {officers.map((o) => (
                    <tr key={o.id}>
                      <td className="py-3.5 px-6">
                        <p className="text-sm font-semibold text-slate-900">{o.fullName}</p>
                        <p className="text-[11px] text-slate-500">{o.designation}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">{o.departmentName}</td>
                      <td className="py-3.5 px-4 text-slate-600">{o.wardCoverage || 'All wards'}</td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {officerCounts[o.id] || 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <form
          onSubmit={handleAddOfficer}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-blue-700" aria-hidden="true" />
            Add Officer to Roster
          </h3>
          <input
            type="text"
            required
            value={offName}
            onChange={(e) => setOffName(e.target.value)}
            placeholder="Officer full name"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
          <input
            type="text"
            required
            value={offDesig}
            onChange={(e) => setOffDesig(e.target.value)}
            placeholder="Designation (e.g., Assistant Engineer)"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
          <select
            value={offDeptId}
            onChange={(e) => setOffDeptId(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {departments.length === 0 ? (
              <option value="">Initialize departments first</option>
            ) : (
              departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))
            )}
          </select>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={offWard}
              onChange={(e) => setOffWard(e.target.value)}
              placeholder="Ward coverage (opt.)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
            <input
              type="email"
              value={offEmail}
              onChange={(e) => setOffEmail(e.target.value)}
              placeholder="Official email (opt.)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={addingOff || departments.length === 0}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            {addingOff && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            Add Officer
          </button>
        </form>
      </div>
    </WorkspaceShell>
  );
}
