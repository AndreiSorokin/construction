'use client';
import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Printer, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { MONTHS_RU, ORDER_STATUS_CLS, ORDER_STATUS_RU, fmtDateTime, lineSum, money, periodLabel } from '@/lib/format';
import { useErrorState } from '@/lib/useErrorState';
import { Badge, Card, ErrorBox, StageTrack, btnDanger, btnGhost, btnPrimary, inputCls, labelCls, appConfirm, appPrompt, HistoryModal } from './ui';
import { useRef } from 'react';

/** блок с заголовком внутри одной рамки-«коробки» (шапка + содержимое — единое целое, не два отдельных блока) */
function Block({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-4 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-stone-200 px-4 py-2.5">
        <h3 className="text-sm font-semibold text-stone-700">{title}</h3>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

export function OrderDetail({ me, boot, o, onBack, onUpdated, onPrint, onDeleted }: {
  me: any; boot: any; o: any; onBack: () => void; onUpdated: (o: any) => void; onPrint: () => void; onDeleted?: (id: string) => void;
}) {
  const [err, setErr] = useErrorState();
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState('');

  const requester = boot.users.find((u: any) => u.id === o.requesterId);
  const curStep = o.status === 'APPROVAL' ? o.chainSteps?.find((s: any) => s.order_ === o.currentStageIndex) : null;
  const myTurn = !!curStep && curStep.approverId === me.id;
  const meFull = boot.users.find((u: any) => u.id === me.id) || me;
  const noDecisions = (o.chainSteps || []).every((s: any) => !s.decision);
  const isAdmin = me.role === 'ADMIN';
  const canEditLines = isAdmin || myTurn || (o.status === 'REJECTED' && o.requesterId === me.id)
    || (o.requesterId === me.id && o.status === 'APPROVAL' && noDecisions);
  const canPrice = isAdmin || !!meFull.canPrice;
  const [showHist, setShowHist] = useState(false);
  const [editLines, setEditLines] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const total = (o.lines || []).reduce((s: number, l: any) => s + lineSum(l), 0);

  const act = async (fn: () => Promise<any>) => {
    setErr(''); setBusy(true);
    try { onUpdated(await fn()); } catch (e: any) { setErr(e?.message || 'Ошибка'); } finally { setBusy(false); }
  };

  // ── полное редактирование параметров наряда (период/объект/ИП/примечание) — только ADMIN ──
  const now = new Date();
  const years = useMemo(() => Array.from({ length: 21 }, (_, i) => now.getFullYear() - 10 + i), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [editInfo, setEditInfo] = useState(false);
  const [eYear, setEYear] = useState(Number(String(o.period).slice(0, 4)) || now.getFullYear());
  const [eMonth, setEMonth] = useState(Number(String(o.period).slice(5, 7)) || now.getMonth() + 1);
  const [eObjectId, setEObjectId] = useState(o.objectId || '');
  const [eIpId, setEIpId] = useState(o.ipId || '');
  const [eNewIpName, setENewIpName] = useState('');
  const [eNote, setENote] = useState(o.note || '');
  const myObjects = boot.objects.filter((x: any) => isAdmin || x.userIds.includes(me.id));

  const startEditInfo = () => {
    setEYear(Number(String(o.period).slice(0, 4)) || now.getFullYear());
    setEMonth(Number(String(o.period).slice(5, 7)) || now.getMonth() + 1);
    setEObjectId(o.objectId || ''); setEIpId(o.ipId || ''); setENewIpName(''); setENote(o.note || '');
    setEditInfo(true);
  };
  const saveEditInfo = async () => {
    if (eIpId === '__new__' && !eNewIpName.trim()) { setErr('Введите название нового ИП.'); return; }
    setErr(''); setBusy(true);
    try {
      let ipId = eIpId;
      if (ipId === '__new__') { const created = await api.ips.create({ name: eNewIpName.trim() }); ipId = created.id; }
      const period = `${eYear}-${String(eMonth).padStart(2, '0')}`;
      onUpdated(await api.ordersX.edit(o.id, { period, objectId: eObjectId || null, ipId: ipId || null, note: eNote }));
      setEditInfo(false);
    } catch (e: any) { setErr(e?.message || 'Не удалось сохранить'); } finally { setBusy(false); }
  };
  const deleteOrderNow = async () => {
    if (!(await appConfirm(`Удалить наряд ${o.number} безвозвратно? Все позиции, история и вложения будут удалены.`, { okText: 'Удалить', danger: true }))) return;
    setErr(''); setBusy(true);
    try { await api.ordersX.remove(o.id); onDeleted?.(o.id); }
    catch (e: any) { setErr(e?.message || 'Не удалось удалить'); setBusy(false); }
  };

  return (
    <div className="mx-auto sm:w-[85%]">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 py-1">
        <button onClick={onBack} className={btnGhost}><ArrowLeft className="h-4 w-4" /> Назад</button>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setShowHist(true)} className={btnGhost}>История · {(o.events || []).length}</button>
          {o.status === 'REJECTED' && (o.requesterId === me.id || me.role === 'ADMIN') && (
            <button disabled={busy} className={btnGhost} onClick={() => act(() => api.ordersX.resubmit(o.id))}>Отправить повторно</button>
          )}
          {isAdmin && (
            <button disabled={busy} className={btnDanger} onClick={deleteOrderNow}><Trash2 className="h-4 w-4" /> Удалить наряд</button>
          )}
          <button onClick={onPrint} className={btnGhost}><Printer className="h-4 w-4" /> Печать</button>
        </div>
      </div>
      <ErrorBox msg={err} />

      <Card className="mb-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg font-bold">{o.number}</span>
            <Badge cls={ORDER_STATUS_CLS[o.status]}>{ORDER_STATUS_RU[o.status]}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-stone-400">{fmtDateTime(o.createdAt)}</span>
            {isAdmin && !editInfo && (
              <button className={btnGhost} onClick={startEditInfo}>Изменить</button>
            )}
          </div>
        </div>

        {editInfo ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>За какой месяц</label>
                <div className="flex flex-wrap gap-2">
                  <select className={`${inputCls} min-w-[9rem] flex-1`} value={eMonth} onChange={(e) => setEMonth(Number(e.target.value))}>
                    {MONTHS_RU.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                  <select className={`${inputCls} w-24`} value={eYear} onChange={(e) => setEYear(Number(e.target.value))}>
                    {years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>На какое ИП закрыть</label>
                <select className={inputCls} value={eIpId} onChange={(e) => setEIpId(e.target.value)}>
                  <option value="">—</option>
                  {boot.ips.map((x: any) => <option key={x.id} value={x.id}>{x.name}{x.vat === false ? ' (упрощёнка)' : ''}</option>)}
                  <option value="__new__">+ Новое ИП…</option>
                </select>
                {eIpId === '__new__' && (
                  <input className={`${inputCls} mt-2`} placeholder="Название нового ИП" value={eNewIpName} onChange={(e) => setENewIpName(e.target.value)} autoFocus />
                )}
              </div>
              <div>
                <label className={labelCls}>Объект</label>
                <select className={inputCls} value={eObjectId} onChange={(e) => setEObjectId(e.target.value)}>
                  <option value="">— не указан —</option>
                  {myObjects.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls}>Примечание</label>
              <textarea className={`${inputCls} min-h-16`} value={eNote} onChange={(e) => setENote(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <button disabled={busy} className={btnPrimary} onClick={saveEditInfo}>Сохранить</button>
              <button disabled={busy} className={btnGhost} onClick={() => setEditInfo(false)}>Отмена</button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1 text-sm">
              <div><span className="text-stone-400">Объект: </span>{o.object?.name || '—'}</div>
              <div>
                <span className="text-stone-400">Период: </span>{periodLabel(o.period)}
                <span className="text-stone-400"> · Организация: </span>{o.ip?.name || '—'}{o.ip?.vat ? ' (НДС)' : ''}
              </div>
            </div>
            <p className="mt-2 text-xs text-stone-400">Заявитель: {requester?.name || '—'}</p>
            {o.note && <p className="mt-2 rounded-lg bg-stone-50 p-2 text-sm">{o.note}</p>}
          </>
        )}
      </Card>

      <Block title="Маршрут согласования">
        {o.chainSteps?.length ? (
          <>
            <StageTrack steps={o.chainSteps} currentIndex={o.currentStageIndex} status={o.status} />
            {o.chainSteps.some((s: any) => s.comment) && (
              <ul className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-xs text-stone-500">
                {o.chainSteps.filter((s: any) => s.comment).map((s: any) => (
                  <li key={s.id}><span className="font-medium text-stone-700">{s.approverName}</span> · «{s.comment}»
                    {s.decidedAt && <span className="text-stone-400"> · {fmtDateTime(s.decidedAt)}</span>}</li>
                ))}
              </ul>
            )}
          </>
        ) : <p className="text-sm text-stone-400">Маршрут пуст — наряд утверждён сразу.</p>}

        {myTurn && (
          <div className="mt-3 border-t border-stone-100 pt-3">
            <input className={inputCls} placeholder="Комментарий (необязательно)" value={comment}
                   onChange={(e) => setComment(e.target.value)} />
            <div className="mt-2 flex gap-2">
              <button disabled={busy} onClick={() => act(() => api.orders.decide(o.id, 'approve', comment || undefined))} className={btnPrimary}>
                <Check className="h-4 w-4" /> Согласовать
              </button>
              <button disabled={busy} onClick={() => act(() => api.orders.decide(o.id, 'reject', comment || undefined))} className={btnDanger}>
                <X className="h-4 w-4" /> Отклонить
              </button>
            </div>
          </div>
        )}
      </Block>

      <Block title={`Состав работ · ${o.lines?.length || 0}`}
        right={canEditLines && (o.lines?.length || 0) > 0 && (
          <button className={editLines ? `${btnGhost} !border-stone-900 !text-stone-900` : btnGhost} onClick={() => setEditLines((v) => !v)}>
            {editLines ? 'Готово' : 'Редактировать'}
          </button>
        )}>
        <div className="-m-4 overflow-x-auto">
          <table className="w-full text-sm" style={{ minWidth: 560 }}>
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-400">
                <th className="p-2 pl-3">Наименование</th>
                <th className="p-2 text-right">Цена</th>
                <th className="p-2 text-right">Кол-во</th>
                <th className="p-2 pr-3 text-right">Сумма</th>
                {canEditLines && editLines && <th className="p-2 pr-3" />}
              </tr>
            </thead>
            <tbody>
              {o.lines?.map((l: any) => (
                <tr key={l.id} className="border-b border-stone-100 last:border-0">
                  <td className="p-2 pl-3">{l.name}</td>
                  <td className="whitespace-nowrap p-2 text-right">{money(Number(l.price))} / {l.unit}</td>
                  <td className="p-2 text-right">{l.qty}</td>
                  <td className="whitespace-nowrap p-2 pr-3 text-right font-medium">{money(lineSum(l))}</td>
                  {canEditLines && editLines && (
                    <td className="whitespace-nowrap p-2 pr-3 text-right text-xs">
                      <button className="text-stone-500 underline" disabled={busy} onClick={async () => {
                        const q = await appPrompt(`Кол-во для «${l.name}»:`, { initial: String(l.qty || '') });
                        if (q === null) return;
                        act(() => api.ordersX.line(o.id, l.id, { qty: q }));
                      }}>кол-во</button>
                      {canPrice && <button className="ml-2 text-stone-500 underline" disabled={busy} onClick={async () => {
                        const p = await appPrompt(`Цена для «${l.name}», ₸:`, { initial: String(l.price ?? '') });
                        if (p === null) return;
                        act(() => api.ordersX.line(o.id, l.id, { price: Number(String(p).replace(',', '.')) || 0 }));
                      }}>цена</button>}
                      <button className="ml-2 text-rose-600 underline" disabled={busy} onClick={async () => {
                        if (await appConfirm(`Удалить позицию «${l.name}» из наряда?`, { okText: 'Удалить', danger: true }))
                          act(() => api.ordersX.removeLine(o.id, l.id));
                      }}>✕</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-stone-200 font-semibold">
                <td className="p-2 pl-3" colSpan={3}>Итого</td>
                <td className="p-2 pr-3 text-right">{money(total)} ₸</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Block>

      <Block title={`Файлы и фото · ${(o.attachments || []).length}`}>
        <div className="flex flex-wrap gap-2">
          {(o.attachments || []).map((a: any) => (
            <button key={a.id} className="rounded-lg border border-stone-200 px-2 py-1 text-xs text-stone-700 hover:bg-stone-50"
              onClick={() => api.files.open(a.id)}>
              {a.filename}{a.fromConsolidated ? ` · из ${a.fromConsolidated}` : ''}
            </button>
          ))}
          <button className={btnGhost} disabled={busy} onClick={() => fileRef.current?.click()}>+ Файл</button>
          <input ref={fileRef} type="file" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
            setBusy(true); setErr('');
            try { await api.ordersX.upload(o.id, f); onUpdated(await api.orders.get(o.id)); }
            catch (er: any) { setErr(er?.message || 'Ошибка загрузки'); } finally { setBusy(false); }
          }} />
        </div>
      </Block>

      {showHist && <HistoryModal title={'История ' + o.number} items={o.events || []} onClose={() => setShowHist(false)} />}
    </div>
  );
}
