'use client';
import {useInputModality} from '@/components/ui/use-input-modality';
import { Button } from '@/components/ui/button';
import {LanguagePicker} from '@/components/ui/language-picker';

import { useCallback, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { LanguageMark } from '@/components/ui/language-mark';
import { Select } from '@/components/ui/select';
import { SwitchControl } from '@/components/ui/selection';
import { Sheet } from '@/components/ui/sheet';
import { Toast } from '@/components/ui/toast';
import { supabase } from '@/lib/supabase';
import { Icon, IconButton } from '@/components/ui/icon';
import type { useCollections } from '@/lib/use-collections';
import { jlptLevels, learningLanguages, type LearningCollection, type TargetLanguage } from '@/lib/collections';

const general = ['unspecified', 'beginner', 'intermediate', 'advanced'];
const cefr = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function levelOptions(language: TargetLanguage) {
  return (language==='ja-JP'?['unspecified',...jlptLevels]:[...general, ...(language === 'zh-CN' ? [] : cefr)]).map(level =>
    <option value={level} key={level}>{levelLabel(level)}</option>);
}

function levelLabel(level: string) {
  return level === 'unspecified' ? 'Set level' : level.charAt(0).toUpperCase() + level.slice(1);
}

export function MyLanguages({ owner, state }: { owner: string; state: ReturnType<typeof useCollections> }) {
 const inputModality=useInputModality();
 const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const opener=useRef<HTMLButtonElement|null>(null);
  const [panel, setPanel] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const removing = useRef(false);
  const [ordering, setOrdering] = useState(false);
  const drag = useRef<{from: number; to: number} | null>(null);
  const savingOrder = useRef(false);
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const [target, setTarget] = useState<TargetLanguage>('fr');
  const [explanation,setExplanation]=useState('zh-CN'),[level,setLevel]=useState('beginner');
  const added=new Set<string>(state.collections.map(item=>item.target_language));
  const available=(Object.keys(learningLanguages) as TargetLanguage[]).filter(code=>!added.has(code)&&(code!=='ja-JP'||state.japaneseReady));
  const row = state.collections.find(item => item.id === panel);
  const dismissNotice = useCallback(() => setNotice(''), []);
  const close = () => { setConfirmRemove(false); setPanel(null); setError(''); setNotice(''); };

  async function change(item: LearningCollection, changes: Record<string, unknown>) {
    if (!supabase || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = item.target_language==='ja-JP'&&changes.preferences ? await supabase.rpc('noted_japanese_preferences',{p_collection:item.id,p_preferences:changes.preferences}) : await supabase.from('learning_collections').update(changes)
        .eq('id', item.id).eq('user_id', owner).select('id').single();
      if (result.error) throw result.error;
      state.refresh();
      setNotice('Language settings updated');
    } catch (failure) {
      setError((failure as { code?: string }).code === '23505'
        ? 'This language with these explanations is already in My Languages.'
        : 'Could not save language settings. Please try again.');
    } finally { setBusy(false); }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    if(added.has(target)){setError('This language is already in My Languages. Open its settings below.');return;}
    if(target==='ja-JP'&&!state.japaneseReady){setError('Japanese needs verified database setup before it can be added.');return;}
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await supabase.from('learning_collections').insert({
        user_id: owner, target_language: target, explanation_language: fields.get('explanation'),
        proficiency_level: fields.get('level'), display_order: Math.min(999, state.collections.length),
      }).select('*').single();
      if (result.error) throw result.error;
      state.select(result.data.id);
      state.refresh();
      close();
      setNotice('Language added');
    } catch (failure) {
      setError((failure as { code?: string }).code === '23505'
        ? 'This language with these explanations is already in My Languages.'
        : 'Could not create this language. Please try again.');
    } finally { setBusy(false); }
  }

  async function remove(item: LearningCollection) {
    if (!supabase || busy || removing.current) return;
    removing.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await supabase.rpc('noted_remove_empty_collection', { p_id: item.id });
      if (result.error) throw result.error;
      if (result.data !== true) throw new Error('Collection could not be removed');
      if (item.id === state.active?.id) {
        const next = state.collections.find(collection => collection.id !== item.id);
        if (next) state.select(next.id);
      }
      state.refresh();
      close();
      setNotice('Language removed');
    } catch (failure) {
      const code = (failure as { code?: string }).code;
      setError(code === '23503'
        ? 'This language contains saved words or learning records and cannot be removed.'
        : code === 'PGRST202' ? 'Language removal is currently unavailable.'
        : 'Could not remove this language. Please try again.');
    } finally {
      removing.current = false;
      setBusy(false);
    }
  }

  async function move(from: number, to: number) {
    if (!supabase || busy || savingOrder.current || from === to || to < 0 || to >= state.collections.length) return;
    const ids = state.collections.map(item => item.id);
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    savingOrder.current = true;
    setBusy(true); setError('');
    try {
      const result = await supabase.rpc('noted_reorder_collections', { p_ids: ids });
      if (result.error) throw result.error;
      state.refresh();
    } catch {
      setError('Could not change the order. Please try again.');
    } finally {
      savingOrder.current = false;
      setBusy(false);
    }
  }

  function trackDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return;
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-order-index]');
    if (!row?.dataset.orderIndex) return;
    drag.current.to = Number(row.dataset.orderIndex);
    setDropTarget(drag.current.to);
  }

  function endDrag() {
    drag.current = null;
    setDropTarget(null);
  }

  const active = row?.id === state.active?.id;
  const name = row && learningLanguages[row.target_language].label;
  const canRemove = row && !(row.target_language === 'en' && row.explanation_language === 'zh-CN');

  return <section aria-label="My Languages" className="my-languages" data-input-modality={inputModality} data-ordering={ordering||undefined}>
    <div className="wb-section-heading">
      <h2>My Languages</h2>
      {state.enabled && state.collections.length > 1 && <Button variant={ordering ? 'secondary' : 'ghost'} size="small" compactSurface disabled={busy}
        aria-pressed={ordering} onClick={() => { setOrdering(!ordering); setError(''); }}>
        {ordering ? 'Done' : 'Edit order'}
      </Button>}
    </div>
    {!state.ready && <p role="status">Loading languages…</p>}
    {state.ready && !state.collections.length && <p>Language settings are unavailable. <button type="button" className="text-button" onClick={state.refresh}>Try again</button></p>}
    <ul className="wb-language-list">
      {state.collections.map((item, index) => {
        const label = learningLanguages[item.target_language].label;
        const contents = <>
          <LanguageMark language={item.target_language}/>
          <span className="wb-language-row-copy">
            <strong>{label}{item.id===state.active?.id&&<small>Active</small>}</strong>
            <small id={`language-details-${item.id}`}>{item.proficiency_level==='unspecified'?'Set level':levelLabel(item.proficiency_level)} · {item.explanation_language === 'en' ? 'English' : 'Chinese'} explanations
              </small>
          </span>
        </>;
        return <li key={item.id} data-order-index={index} data-drop-target={dropTarget === index || undefined}>
          {state.enabled && !ordering
            ? <button className="wb-language-row" data-active={item.id===state.active?.id||undefined} type="button" aria-haspopup="dialog"
                aria-label={`Settings for ${label}`} aria-describedby={`language-details-${item.id}`} onClick={event => { opener.current=event.currentTarget; setError(''); setPanel(item.id); }}>
                {contents}<Icon name="chevronRight" size={16}/>
              </button>
            : <div className="wb-language-row">{contents}{ordering && <div className="wb-order-actions">
                <IconButton icon="grip" label={`Reorder ${label}`} className="wb-order-handle"
                  aria-keyshortcuts="ArrowUp ArrowDown" aria-disabled={busy || undefined}
                  onKeyDown={event => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                    event.preventDefault();
                    void move(index, index + (event.key === 'ArrowUp' ? -1 : 1));
                  }}
                  onPointerDown={event => {
                    if (!event.isPrimary || event.button !== 0 || busy) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    drag.current = {from: index, to: index};
                    setDropTarget(index);
                  }}
                  onPointerMove={trackDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
                  onPointerUp={event => {
                    trackDrag(event);
                    const order = drag.current;
                    endDrag();
                    if (order) void move(order.from, order.to);
                  }}/>
                <div className="wb-order-alternatives">
                  {index > 0 && <Button variant="ghost" size="small" aria-disabled={busy || undefined}
                    aria-label={`Move ${label} up`} onClick={() => void move(index, index - 1)}>Move up</Button>}
                  {index < state.collections.length - 1 && <Button variant="ghost" size="small" aria-disabled={busy || undefined}
                    aria-label={`Move ${label} down`} onClick={() => void move(index, index + 1)}>Move down</Button>}
                </div>
              </div>}</div>}
        </li>;
      })}
    </ul>
    {state.enabled && <button type="button" className="text-button" disabled={busy} aria-haspopup="dialog"
      onClick={event => { opener.current=event.currentTarget; setError(''); setTarget(available[0]||'fr'); setExplanation('zh-CN'); setLevel(available[0]==='ja-JP'?'N5':'beginner'); setPanel('add'); }}><Icon name="add" size={16}/> Add a language</button>}

    {panel === 'add' && <Sheet title="Add a language" busy={busy} onClose={close} returnFocus={opener}>
      <form className="language-sheet-fields wb-language-settings" onSubmit={create}>
        {available.length>0?<>
        <div className="wb-setting-field">Language to learn
          <LanguagePicker plain align="start" label="Language to learn" value={target} disabled={busy}
            options={Object.entries(learningLanguages).map(([code,lang])=>({id:code,label:lang.label,language:code,disabled:added.has(code)||(code==='ja-JP'&&!state.japaneseReady),description:added.has(code)?'Already added':code==='ja-JP'&&!state.japaneseReady?'Setup required':undefined}))}
            onSelect={value=>{setTarget(value as TargetLanguage);setLevel(value==='ja-JP'?'N5':'beginner');}}/>
        </div>
        <div className="wb-setting-field">Explanation language
          <LanguagePicker plain align="start" label="Explanation language" value={explanation} disabled={busy}
            options={[{id:'zh-CN',label:'Chinese'},{id:'en',label:'English'}]} onSelect={setExplanation}/>
          <input type="hidden" name="explanation" value={explanation}/>
        </div>
        <div className="wb-setting-field">Approximate level
          <LanguagePicker plain align="start" label="Approximate level" value={level} disabled={busy}
            options={levelOptions(target).map(option=>({id:String(option.props.value),label:String(option.props.children)}))} onSelect={setLevel}/>
          <input type="hidden" name="level" value={level}/>
        </div>
        </>:<p>All available languages are already in My Languages.</p>}
        {!state.japaneseReady&&<small className="wb-supporting">Japanese is not available yet.</small>}
        {state.collections.length>0&&<div className="wb-setting-field"><span>Already added</span>{state.collections.map(item=><button key={item.id} type="button" className="text-button" disabled={busy} aria-label={`Open ${learningLanguages[item.target_language].label} settings`} onClick={()=>{setError('');setPanel(item.id);}}>{learningLanguages[item.target_language].label}<Icon name="chevronRight" size={16}/></button>)}</div>}
        {error && <p role="alert">{error}</p>}
        {available.length>0&&<Button type="submit" disabled={busy||added.has(target)}>{busy ? 'Adding…' : `Add ${learningLanguages[target].label}`}</Button>}
        <Button variant="secondary" disabled={busy} onClick={close}>Cancel</Button>
      </form>
    </Sheet>}

    {row && <Sheet title={confirmRemove?'Remove language?':'Language settings'} busy={busy} onClose={close} returnFocus={opener}>
      {confirmRemove ? <div className="language-sheet-fields wb-language-settings">
        <p>Remove {name} from My Languages? Only languages without saved words or learning records can be removed.</p>
        {error && <p role="alert">{error}</p>}
        <Button variant="secondary" disabled={busy} onClick={()=>{setConfirmRemove(false);setError('');}}>Cancel</Button>
        <Button variant="destructive" disabled={busy} onClick={()=>void remove(row)}>{busy?'Removing…':'Remove language'}</Button>
      </div> : <div className="language-sheet-fields wb-language-settings">
        <p className="wb-sheet-identity"><LanguageMark language={row.target_language}/><strong>{name}</strong></p>
        <div className="wb-setting-field">Explanation language
          <LanguagePicker plain compact align="start" label={`Explanation language for ${name}`} value={row.explanation_language}
            disabled={busy||row.target_language==='en'} options={[{id:'zh-CN',label:'Chinese'},{id:'en',label:'English'}]}
            onSelect={value=>void change(row,{explanation_language:value})}/>
          <small>{row.target_language==='en'?'Choose an explanation language when adding an English collection.':'Changes future explanations. Saved meanings stay as written.'}</small>
        </div>
        <div className="wb-setting-field">Learning level
          <LanguagePicker plain compact align="start" label={`Level for ${name}`} value={row.proficiency_level} disabled={busy}
            options={levelOptions(row.target_language).map(option=>({id:String(option.props.value),label:String(option.props.children)}))}
            onSelect={value=>void change(row,{proficiency_level:value})}/>
        </div>
        <SwitchControl label="Auto pronunciation" disabled={busy} checked={row.preferences.auto_pronunciation !== false}
          onChange={event => void change(row, { preferences: { ...row.preferences, auto_pronunciation: event.target.checked } })}/>
        {row.target_language==='ja-JP'&&<><SwitchControl label="Show furigana" disabled={busy} checked={row.preferences.furigana!==false} onChange={event=>void change(row,{preferences:{...row.preferences,furigana:event.target.checked}})}/><SwitchControl label="Show romaji" disabled={busy} checked={row.preferences.romaji===true} onChange={event=>void change(row,{preferences:{...row.preferences,romaji:event.target.checked}})}/></>}
        {row.target_language === 'en' && <label>Pronunciation<Select disabled={busy} value={row.preferences.accent === 'US' ? 'US' : 'UK'}
          onChange={event => void change(row, { preferences: { ...row.preferences, accent: event.target.value } })}>
          <option value="UK">UK</option><option value="US">US</option>
        </Select></label>}
        {active ? <p className="wb-supporting">Currently active</p> :
          <Button className="wb-settings-action" variant="ghost" size="small" disabled={busy} onClick={() => { state.select(row.id); setNotice('Active language updated'); }}>
            Set as active language
          </Button>}
        {error && <p role="alert">{error}</p>}
        {canRemove&&<button type="button" className="text-button wb-settings-action wb-remove-language" disabled={busy} onClick={()=>{setError('');setConfirmRemove(true);}}>Remove language</button>}
        <Button disabled={busy} onClick={close}>Done</Button>
      </div>}
    </Sheet>}
    {error && !panel && <p role="alert">{error}</p>}
    {notice && <Toast message={notice} onDismiss={dismissNotice}/>}
  </section>;
}
