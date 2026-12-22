import { houseEdge, type DeckCount } from '../engine/rules';
import { useT } from '../i18n';
import { fill } from '../lib/format';
import { helpLevel, useSettings, type Coach, type CountCheck, type CountHelp, type Speed } from '../state/settings';
import { Seg, Sheet } from '../ui/kit';

export function TableSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const s = t.table.settings;
  const rules = useSettings((x) => x.rules);
  const trainer = useSettings((x) => x.trainer);
  const setRules = useSettings((x) => x.setRules);
  const setTrainer = useSettings((x) => x.setTrainer);
  const table3d = useSettings((x) => x.table3d);
  const setTable3d = useSettings((x) => x.setTable3d);
  const level = useSettings(helpLevel);
  const onOff = [
    { value: true, label: t.common.on },
    { value: false, label: t.common.off },
  ];

  return (
    <Sheet open={open} onClose={onClose} title={s.title}>
      <h3 className="group-title">{s.trainer}</h3>
      <div className="field">
        <span className="field-label">{s.countHelp}</span>
        <Seg<CountHelp>
          label={s.countHelp}
          value={trainer.countHelp}
          onChange={(v) => setTrainer({ countHelp: v })}
          options={[
            { value: 'auto', label: s.auto },
            { value: 'full', label: s.full },
            { value: 'tags', label: s.tags },
            { value: 'peek', label: s.onTap },
            { value: 'off', label: t.common.off },
          ]}
        />
        <span className="field-hint">
          {s.countHelpHint}
          {trainer.countHelp === 'auto' && <> {fill(s.autoNow, { level: t.table.help.names[level] })}</>}
        </span>
      </div>
      <div className="field">
        <span className="field-label">{s.countCheck}</span>
        <Seg<CountCheck>
          label={s.countCheck}
          value={trainer.countCheck}
          onChange={(v) => setTrainer({ countCheck: v })}
          options={[
            { value: 'off', label: t.common.off },
            { value: 'round', label: s.everyRound },
            { value: 'three', label: s.everyThree },
            { value: 'shuffle', label: s.atShuffle },
          ]}
        />
        <span className="field-hint">{s.countCheckHint}</span>
      </div>
      <div className="field">
        <span className="field-label">{s.askTrue}</span>
        <Seg label={s.askTrue} value={trainer.askTrue} onChange={(v) => setTrainer({ askTrue: v })} options={onOff} />
      </div>
      <div className="field">
        <span className="field-label">{s.coach}</span>
        <Seg<Coach>
          label={s.coach}
          value={trainer.coach}
          onChange={(v) => setTrainer({ coach: v })}
          options={[
            { value: 'off', label: t.common.off },
            { value: 'basic', label: s.coachBasic },
            { value: 'index', label: s.coachIndex },
          ]}
        />
        <span className="field-hint">{s.coachHint}</span>
      </div>
      <div className="field">
        <span className="field-label">{s.speed}</span>
        <Seg<Speed>
          label={s.speed}
          value={trainer.speed}
          onChange={(v) => setTrainer({ speed: v })}
          options={[
            { value: 'slow', label: t.drill.speeds.slow },
            { value: 'normal', label: t.drill.speeds.normal },
            { value: 'fast', label: t.drill.speeds.fast },
          ]}
        />
      </div>
      <div className="field">
        <span className="field-label">{s.table3d}</span>
        <Seg label={s.table3d} value={table3d} onChange={setTable3d} options={onOff} />
        <span className="field-hint">{s.table3dHint}</span>
      </div>

      <h3 className="group-title">{s.rules}</h3>
      <div className="field">
        <span className="field-label">{s.decks}</span>
        <Seg<DeckCount>
          label={s.decks}
          value={rules.decks}
          onChange={(v) => setRules({ decks: v })}
          options={[
            { value: 4, label: '4' },
            { value: 6, label: '6' },
            { value: 8, label: '8' },
          ]}
        />
      </div>
      <div className="field">
        <span className="field-label">{s.soft17}</span>
        <Seg
          label={s.soft17}
          value={rules.h17}
          onChange={(v) => setRules({ h17: v })}
          options={[
            { value: true, label: s.hits },
            { value: false, label: s.stands },
          ]}
        />
      </div>
      <div className="field">
        <span className="field-label">{s.das}</span>
        <Seg label={s.das} value={rules.das} onChange={(v) => setRules({ das: v })} options={onOff} />
      </div>
      <div className="field">
        <span className="field-label">{s.surrender}</span>
        <Seg label={s.surrender} value={rules.surrender} onChange={(v) => setRules({ surrender: v })} options={onOff} />
      </div>
      <div className="field">
        <span className="field-label">{s.bjPays}</span>
        <Seg<1.5 | 1.2>
          label={s.bjPays}
          value={rules.bjPays}
          onChange={(v) => setRules({ bjPays: v })}
          options={[
            { value: 1.5, label: '3 : 2' },
            { value: 1.2, label: '6 : 5' },
          ]}
        />
        <span className="field-hint">
          {fill(s.houseEdge, { n: houseEdge(rules).toFixed(2) })} {s.rulesNote}
        </span>
      </div>
    </Sheet>
  );
}
