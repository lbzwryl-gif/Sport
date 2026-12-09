import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useLiveData } from '../../core/useLiveData';
import { useToday } from '../../core/useToday';
import { logWater, undoWater } from '../../core/services';
import { storage } from '../../core/storage';
import { Button, Note, Panel, Section, Skeleton, useToast } from '../../design/ui';
import { sum } from '../../domain/progress';
import { formatNumber } from '../../i18n/format';
import { he } from '../../i18n/he';
import { InstallGuide } from '../../pwa/InstallGuide';
import { shouldSuggestInstall } from '../../pwa/install';
import { WeightSheet } from '../weight/WeightSheet';
import {
  AchievementsCard,
  HomeHeader,
  InstallBanner,
  MeasurementsCard,
  TipsCard,
  WeekCard,
  WorkoutCard,
} from './cards';
import { HOME_TOPICS, loadHome } from './loadHome';
import { recommend } from './recommendations';
import { TodayCard } from './TodayCard';
import { WeightCard } from './WeightCard';
import './home.css';

const INSTALL_HINT_DISMISSED = 'installHintDismissed';

function HomeSkeleton() {
  return (
    <div className="screen" aria-busy="true">
      <div className="stack" style={{ marginTop: 'var(--s-10)' }}>
        <Skeleton height={64} />
        <Skeleton height={330} />
        <Skeleton height={300} />
      </div>
    </div>
  );
}

function HomeLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="screen">
      <Panel>
        <div className="stack">
          <Note icon="info">{he.errors.loadFailed}</Note>
          <Button size="sm" icon="refresh" onClick={onRetry}>
            {he.common.retry}
          </Button>
        </div>
      </Panel>
    </div>
  );
}

/**
 * The dashboard. Every figure comes from what the person saved; where nothing has been saved yet
 * (meals, workouts) the card says so instead of showing zeros.
 */
export function HomeScreen() {
  const toast = useToast();
  const navigate = useNavigate();
  const today = useToday();
  const home = useLiveData(() => loadHome(today), HOME_TOPICS, [today]);
  const [weightOpen, setWeightOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [installHidden, setInstallHidden] = useState(() => storage.get(INSTALL_HINT_DISMISSED) === '1');

  const { data } = home;
  if (home.loading) return <HomeSkeleton />;
  if (!data) return home.error ? <HomeLoadError onRetry={home.reload} /> : null;

  const now = new Date();
  const latestWeight = data.weights[data.weights.length - 1];
  const waterTotal = sum(data.waterLogs.map((log) => log.amountMl));
  const tips = recommend({
    now,
    waterTargetMl: data.goals?.waterMl ?? null,
    waterTodayMl: waterTotal,
    lastWeightAt: latestWeight?.measuredAt ?? null,
    lastBackupAt: data.lastBackupAt,
    profileCreatedAt: data.profile.createdAt,
  });

  const undo = async (id: string) => {
    try {
      await undoWater(id);
      toast.show({ message: he.home.today.undone });
    } catch {
      toast.show({ message: he.home.today.failed });
    }
  };

  const addWater = async (ml: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const log = await logWater(ml);
      toast.show({
        message: he.home.today.added(formatNumber(ml)),
        actionLabel: he.common.undo,
        onAction: () => void undo(log.id),
      });
    } catch {
      toast.show({ message: he.home.today.failed });
    } finally {
      setBusy(false);
    }
  };

  const undoLast = () => {
    const last = data.waterLogs[data.waterLogs.length - 1];
    if (last) void undo(last.id);
  };

  const dismissInstall = () => {
    storage.set(INSTALL_HINT_DISMISSED, '1');
    setInstallHidden(true);
  };

  return (
    <div className="screen">
      <HomeHeader name={data.profile.displayName} now={now} />

      <div className="home-stack">
        {shouldSuggestInstall() && !installHidden ? (
          <InstallBanner onHow={() => setGuideOpen(true)} onDismiss={dismissInstall} />
        ) : null}

        <WeightCard
          weights={data.weights}
          goal={data.profile.goal}
          today={today}
          onUpdate={() => setWeightOpen(true)}
        />
      </div>

      <Section title={he.home.today.title}>
        <TodayCard
          goals={data.goals}
          waterLogs={data.waterLogs}
          busy={busy}
          onAddWater={(ml) => void addWater(ml)}
          onUndoLast={undoLast}
        />
      </Section>

      <Section title={he.home.workout.title}>
        <WorkoutCard />
      </Section>

      <Section title={he.home.week.title}>
        <WeekCard today={today} />
      </Section>

      <Section title={he.home.measurements.title}>
        <MeasurementsCard weight={latestWeight} today={today} />
      </Section>

      <Section title={he.home.achievements.title}>
        <AchievementsCard achievements={data.achievements} today={today} />
      </Section>

      <Section title={he.home.tips.title} subtitle={he.home.tips.subtitle}>
        <TipsCard
          tips={tips}
          onUpdateWeight={() => setWeightOpen(true)}
          onOpenBackup={() => navigate('/profile#backup')}
        />
      </Section>

      <WeightSheet open={weightOpen} onClose={() => setWeightOpen(false)} currentKg={latestWeight?.value} />
      <InstallGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
