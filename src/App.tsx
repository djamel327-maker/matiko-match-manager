import { useCallback, useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { LiveMatchScreen } from './screens/LiveMatchScreen';
import { MatchSetupScreen } from './screens/MatchSetupScreen';
import { MatchSummaryScreen } from './screens/MatchSummaryScreen';
import { TeamsScreen } from './screens/TeamsScreen';
import type {
  ActiveMatch,
  AppScreen,
  SavedPlayer,
  SavedTeam,
} from './types/match';
import {
  loadActiveMatch,
  loadLastFinishedMatch,
  loadSavedPlayers,
  loadSavedTeams,
  loadSoundEnabled,
  saveActiveMatch,
  saveLastFinishedMatch,
  saveSavedPlayers,
  saveSavedTeams,
  saveSoundEnabled,
} from './utils/storage';

export function App() {
  const [teams, setTeams] = useState<SavedTeam[]>(() => loadSavedTeams());
  const [players, setPlayers] = useState<SavedPlayer[]>(() => loadSavedPlayers());
  const [activeMatch, setActiveMatch] = useState<ActiveMatch | null>(() =>
    loadActiveMatch()
  );
  const [lastFinishedMatch, setLastFinishedMatch] = useState<ActiveMatch | null>(
    () => loadLastFinishedMatch()
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    loadSoundEnabled()
  );

  // إذا كانت هناك مباراة جارية محفوظة محلياً نفتحها مباشرة لعدم ضياع التوقيت
  const [screen, setScreen] = useState<AppScreen>(() =>
    loadActiveMatch() ? 'live' : 'teams'
  );

  // مزامنة تلقائية مع LocalStorage (Offline-First)
  useEffect(() => {
    saveSavedTeams(teams);
  }, [teams]);

  useEffect(() => {
    saveSavedPlayers(players);
  }, [players]);

  useEffect(() => {
    saveActiveMatch(activeMatch);
  }, [activeMatch]);

  useEffect(() => {
    saveLastFinishedMatch(lastFinishedMatch);
  }, [lastFinishedMatch]);

  useEffect(() => {
    saveSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  const handleUpdateMatch = useCallback(
    (updater: (prev: ActiveMatch) => ActiveMatch) => {
      setActiveMatch((prev) => (prev ? updater(prev) : prev));
    },
    []
  );

  const handleStartMatch = (newMatch: ActiveMatch) => {
    setActiveMatch(newMatch);
    setScreen('live');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinishMatch = () => {
    if (!activeMatch) return;
    const finished: ActiveMatch = {
      ...activeMatch,
      isRunning: false,
      endedAt: Date.now(),
    };
    setLastFinishedMatch(finished);
    setActiveMatch(null);
    setScreen('summary');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateTeamInline = (team: SavedTeam) => {
    setTeams((prev) => [team, ...prev]);
  };

  const handleCreatePlayerInline = (player: SavedPlayer) => {
    setPlayers((prev) => [player, ...prev]);
  };

  return (
    <div dir="rtl" className="min-h-dvh text-slate-50">
      <main>
        {screen === 'teams' && (
          <TeamsScreen
            teams={teams}
            players={players}
            onSaveTeams={setTeams}
            onSavePlayers={setPlayers}
            onGoToSetup={() => {
              setScreen('setup');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {screen === 'setup' && (
          <MatchSetupScreen
            teams={teams}
            players={players}
            onCreateTeamInline={handleCreateTeamInline}
            onCreatePlayerInline={handleCreatePlayerInline}
            onStartMatch={handleStartMatch}
          />
        )}

        {screen === 'live' && activeMatch && (
          <LiveMatchScreen
            match={activeMatch}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((prev) => !prev)}
            onUpdateMatch={handleUpdateMatch}
            onFinishMatch={handleFinishMatch}
          />
        )}

        {screen === 'summary' && lastFinishedMatch && (
          <MatchSummaryScreen
            match={lastFinishedMatch}
            onStartNewMatch={() => {
              setScreen('setup');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoToTeams={() => {
              setScreen('teams');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      <BottomNav
        currentScreen={screen}
        hasActiveMatch={Boolean(activeMatch)}
        hasLastSummary={Boolean(lastFinishedMatch)}
        onNavigate={(nextScreen) => {
          if (nextScreen === 'live' && !activeMatch) return;
          if (nextScreen === 'summary' && !lastFinishedMatch) return;
          setScreen(nextScreen);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}

export default App;
