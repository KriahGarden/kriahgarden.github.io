import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { avatars, curriculum, type CurriculumItem } from "./data/curriculum";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

type ChildProfile = {
  id: string;
  owner_id: string;
  name: string;
  avatar: string;
  stage: number;
  accuracy: number;
  questions_answered_total: number;
  questions_correct_total: number;
  practice_minutes: number;
  streak: number;
  last_practice_on: string | null;
  stars_total: number;
  unlocked_avatars: string[];
  unlocked_game_modes: string[];
  garden_coins: number;
  garden_items: string[];
};

type ReviewRecord = {
  item_id: string;
  stage: number;
  review_count: number;
  correct_count: number;
};

type GameId = "hear" | "build" | "pots" | "copycat" | "memory" | "say" | "picture";
type Question = {
  item: CurriculumItem;
  game: GameId;
  options: CurriculumItem[];
};
type GardenResource = {
  id: string;
  name: string;
  emoji: string;
  area: "garden" | "farm";
  cost: number;
  requiredChallenges: number;
  description: string;
};
type RecognitionEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type RecognitionErrorEvent = { error?: string };
type BrowserRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  start: () => void;
};
type RecognitionConstructor = new () => BrowserRecognition;
type BrowserSpeechWindow = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};

const gameLabels: Record<GameId, string> = {
  hear: "Hear & Tap",
  build: "Build It",
  pots: "Silly Pots",
  copycat: "Copycat",
  memory: "Memory Match",
  say: "Say It Out Loud",
  picture: "Picture Meaning",
};

const gamesByStage: GameId[][] = [
  ["hear", "pots", "copycat", "memory", "say"],
  ["hear", "build", "pots", "copycat", "memory"],
  ["build", "pots", "copycat", "memory", "say"],
  ["hear", "build", "pots", "memory", "picture"],
  ["hear", "build", "copycat", "say"],
  ["build", "pots", "copycat", "memory", "say"],
];

const farmUnlockChallenges = 5;
const gardenResources: GardenResource[] = [
  { id: "sunflower", name: "Sunflower seeds", emoji: "🌻", area: "garden", cost: 3, requiredChallenges: 1, description: "Bright flowers for your first garden bed." },
  { id: "berry_bush", name: "Berry bush", emoji: "🫐", area: "garden", cost: 6, requiredChallenges: 2, description: "A sweet little bush for your growing garden." },
  { id: "apple_tree", name: "Apple tree", emoji: "🍎", area: "garden", cost: 9, requiredChallenges: 3, description: "A tree that will make your garden feel like home." },
  { id: "pumpkin", name: "Pumpkin seeds", emoji: "🎃", area: "farm", cost: 8, requiredChallenges: farmUnlockChallenges, description: "Plant your first crop on the new farm." },
  { id: "wheat", name: "Wheat seeds", emoji: "🌾", area: "farm", cost: 7, requiredChallenges: farmUnlockChallenges, description: "Fill a farm row with golden wheat." },
];

function getPlotResources(items: string[], area: GardenResource["area"]): GardenResource[] {
  return items.flatMap((itemId) => {
    const resource = gardenResources.find((candidate) => candidate.id === itemId);
    return resource?.area === area ? [resource] : [];
  });
}

const mascotPraise = [
  "Garden gnomes are doing a victory dance!",
  "A tiny trumpet just played in my hat!",
  "That answer was so good my socks applauded!",
  "The parrot says: ba-ba-brilliant!",
  "The garden carrots are cheering for you!",
];

const mascotEncouragement = [
  "Oopsie-daisy! Let's try another one.",
  "That one was a sneaky pickle. Keep going!",
  "No worries! Even my hat gets it wrong sometimes.",
  "The answer hopped away. We'll catch the next one!",
];

const speakHebrew = (text: string): boolean => {
  if (!("speechSynthesis" in window)) return false;
  const voice = window.speechSynthesis.getVoices().find((item) => item.lang.toLowerCase().startsWith("he"));
  if (!voice) return false;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.78;
  utterance.volume = 1;
  window.speechSynthesis.speak(utterance);
  return true;
};

function makeQuestions(stageIndex: number, reviews: Record<string, ReviewRecord>, unlockedModes: string[]): Question[] {
  const stage = curriculum[stageIndex] ?? curriculum[0];
  const gameList = (gamesByStage[stageIndex] ?? gamesByStage[0]).filter((game) =>
    !["memory", "say", "picture"].includes(game) || unlockedModes.includes(game),
  );
  const leastPracticed = [...stage.items].sort(
    (left, right) => (reviews[left.id]?.review_count ?? 0) - (reviews[right.id]?.review_count ?? 0),
  );
  const selected = Array.from({ length: 8 }, (_, index) => leastPracticed[index % leastPracticed.length]);

  return selected.map((item, index) => {
    const game = gameList[index % gameList.length];
    const distractors = stage.items.filter((candidate) => candidate.id !== item.id);
    const shuffled = [...distractors].sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [item, ...shuffled].sort(() => Math.random() - 0.5);
    return { item, game, options };
  });
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [familyReviews, setFamilyReviews] = useState<Record<string, Record<string, ReviewRecord>>>({});
  const [selectedChild, setSelectedChild] = useState<ChildProfile | null>(null);
  const [reviews, setReviews] = useState<Record<string, ReviewRecord>>({});
  const [screen, setScreen] = useState<"home" | "parent" | "kidPicker" | "child" | "play" | "summary">("home");
  const [authMode, setAuthMode] = useState<"login" | "signup">("signup");
  const [gameQuestions, setGameQuestions] = useState<Question[]>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [summaryCorrect, setSummaryCorrect] = useState(0);
  const [summaryGardenCoins, setSummaryGardenCoins] = useState(0);
  const [completedChallenges, setCompletedChallenges] = useState(0);
  const [showSoundHints, setShowSoundHints] = useState(false);
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState<boolean | null>(null);
  const [mascotLine, setMascotLine] = useState("Ready for a little Hebrew adventure?");
  const [summaryStars, setSummaryStars] = useState(0);
  const [stageUnlocked, setStageUnlocked] = useState(false);
  const [newGameMode, setNewGameMode] = useState<GameId | null>(null);
  const [speechCheckMessage, setSpeechCheckMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [audioAvailable, setAudioAvailable] = useState(false);
  const [showAudioHelp, setShowAudioHelp] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null);
  const [showParentGate, setShowParentGate] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setErrorMessage(error.message);
      setSession(data.session);
      setLoading(false);
    }).catch((error: unknown) => {
      if (active) {
        setErrorMessage(getErrorMessage(error));
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setChildren([]);
        setFamilyReviews({});
        setSelectedChild(null);
        setCompletedChallenges(0);
        setScreen("home");
      } else {
        setScreen("parent");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const updateVoiceStatus = () => {
      const available = "speechSynthesis" in window
        && window.speechSynthesis.getVoices().some((voice) => voice.lang.toLowerCase().startsWith("he"));
      setAudioAvailable(available);
    };
    updateVoiceStatus();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.addEventListener("voiceschanged", updateVoiceStatus);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", updateVoiceStatus);
    }
  }, []);

  useEffect(() => {
    const onInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    window.addEventListener("beforeinstallprompt", onInstall);
    return () => window.removeEventListener("beforeinstallprompt", onInstall);
  }, []);

  const loadFamily = useCallback(async (userId: string) => {
    if (!supabase) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("children")
        .select("*")
        .eq("owner_id", userId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      setChildren(data ?? []);
      const { data: reviewRows, error: reviewError } = await supabase
        .from("item_reviews")
        .select("child_id, item_id, stage, review_count, correct_count");
      if (reviewError) throw reviewError;
      const grouped: Record<string, Record<string, ReviewRecord>> = {};
      for (const review of reviewRows ?? []) {
        grouped[review.child_id] ??= {};
        grouped[review.child_id][review.item_id] = review;
      }
      setFamilyReviews(grouped);
      setScreen("parent");
    } catch (error: unknown) {
      setErrorMessage(`Couldn't load your family yet: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (session?.user.id) void loadFamily(session.user.id);
  }, [session?.user.id, loadFamily]);

  const currentQuestion = gameQuestions[questionIndex];
  const currentStage = selectedChild ? curriculum[selectedChild.stage] ?? curriculum[0] : curriculum[0];
  const gardenPlants = selectedChild ? getPlotResources(selectedChild.garden_items, "garden") : [];
  const farmCrops = selectedChild ? getPlotResources(selectedChild.garden_items, "farm") : [];
  const farmUnlocked = completedChallenges >= farmUnlockChallenges;
  const progressPercent = useMemo(() => {
    if (!selectedChild) return 0;
    const stage = curriculum[selectedChild.stage] ?? curriculum[0];
    const mastered = stage.items.filter((item) => (reviews[item.id]?.review_count ?? 0) >= 25).length;
    return Math.round((mastered / stage.items.length) * 100);
  }, [reviews, selectedChild]);

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setErrorMessage("");
    setNotice("");
    try {
      const result = authMode === "signup"
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (authMode === "signup" && !result.data.session) {
        setNotice("Check your email to confirm your parent account, then come back to sign in.");
        setAuthMode("login");
      }
    } catch (error: unknown) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleParentGate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !session?.user.email) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("parentPassword") ?? "");
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: session.user.email, password });
      if (error) throw error;
      setShowParentGate(false);
      setScreen("parent");
    } catch (error: unknown) {
      setErrorMessage(`Parent check didn't work: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error: unknown) {
      setErrorMessage(`Couldn't sign out: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const createChild = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !session) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("childName") ?? "").trim();
    const avatar = String(form.get("avatar") ?? avatars[0]);
    if (!name) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("children")
        .insert({ owner_id: session.user.id, name, avatar })
        .select("*")
        .single();
      if (error) throw error;
      setChildren((existing) => [...existing, data]);
      setNotice(`${name}'s garden is ready!`);
    } catch (error: unknown) {
      setErrorMessage(`Couldn't add that child: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const openChild = async (child: ChildProfile) => {
    if (!supabase) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase
        .from("item_reviews")
        .select("item_id, stage, review_count, correct_count")
        .eq("child_id", child.id);
      if (error) throw error;
      const reviewMap: Record<string, ReviewRecord> = {};
      for (const record of data ?? []) reviewMap[record.item_id] = record;
      const { count, error: challengeError } = await supabase
        .from("practice_sessions")
        .select("id", { count: "exact", head: true })
        .eq("child_id", child.id);
      if (challengeError) throw challengeError;
      setReviews(reviewMap);
      setCompletedChallenges(count ?? 0);
      setFamilyReviews((existing) => ({ ...existing, [child.id]: reviewMap }));
      setSelectedChild(child);
      setScreen("child");
    } catch (error: unknown) {
      setErrorMessage(`Couldn't load ${child.name}'s progress: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const updateStage = async (child: ChildProfile, stage: number) => {
    if (!supabase) return;
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("children")
        .update({ stage })
        .eq("id", child.id)
        .select("*")
        .single();
      if (error) throw error;
      setChildren((existing) => existing.map((item) => item.id === child.id ? data : item));
      if (selectedChild?.id === child.id) setSelectedChild(data);
      setNotice(`${child.name}'s level was updated.`);
    } catch (error: unknown) {
      setErrorMessage(`Couldn't update ${child.name}'s level: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const startSession = () => {
    if (!selectedChild) return;
    setGameQuestions(makeQuestions(selectedChild.stage, reviews, selectedChild.unlocked_game_modes ?? []));
    setQuestionIndex(0);
    setCorrectAnswers(0);
    setLastAnswerCorrect(null);
    setShowSoundHints(false);
    setSpeechCheckMessage("");
    setMascotLine("Eight tiny challenges. One very silly mascot. Let's go!");
    setScreen("play");
  };

  const finishSession = async (correctCount: number, elapsedSeconds: number) => {
    if (!supabase || !session || !selectedChild) return;
    const total = gameQuestions.length;
    const earned = Math.max(1, Math.round((correctCount / total) * 5));
    const today = new Date().toISOString().slice(0, 10);
    const lastDay = selectedChild.last_practice_on;
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const nextStreak = lastDay === today
      ? selectedChild.streak
      : lastDay === yesterday ? selectedChild.streak + 1 : 1;
    const totalQuestions = selectedChild.questions_answered_total + total;
    const totalCorrect = selectedChild.questions_correct_total + correctCount;
    const accuracy = Math.round((totalCorrect / Math.max(1, totalQuestions)) * 100);
    const totalStars = selectedChild.stars_total + earned;
    const gardenCoinsEarned = 3 + Math.floor(correctCount / 2);
    const previousModes = (selectedChild.unlocked_game_modes ?? [])
      .filter((mode): mode is GameId => mode in gameLabels);
    const unlockedModes = [
      ...new Set<GameId>([
        ...previousModes,
        ...(totalStars >= 10 ? ["memory" as const] : []),
        ...(totalStars >= 25 ? ["say" as const] : []),
        ...(totalStars >= 40 ? ["picture" as const] : []),
      ]),
    ];
    const newlyUnlockedMode = unlockedModes.find((mode) => !previousModes.includes(mode)) ?? null;
    const unlocked = [...new Set([
      ...(selectedChild.unlocked_avatars ?? [avatars[0]]),
      ...(totalStars >= 10 ? [avatars[1]] : []),
      ...(totalStars >= 25 ? [avatars[2]] : []),
      ...(totalStars >= 50 ? [avatars[3]] : []),
    ])];
    const stageRows = curriculum[selectedChild.stage]?.items ?? [];
    let nextStage = selectedChild.stage;
    let advanced = false;

    const { data: freshReviews, error: reviewError } = await supabase
      .from("item_reviews")
      .select("item_id, review_count")
      .eq("child_id", selectedChild.id)
      .eq("stage", selectedChild.stage);
    if (reviewError) {
      setErrorMessage(`Couldn't check level mastery: ${reviewError.message}`);
      return;
    }
    const reviewMap = new Map((freshReviews ?? []).map((item) => [item.item_id, item.review_count]));
    if (
      selectedChild.stage < curriculum.length - 1
      && stageRows.length > 0
      && stageRows.every((item) => (reviewMap.get(item.id) ?? 0) >= 25)
    ) {
      nextStage += 1;
      advanced = true;
    }

    const { error: sessionError } = await supabase.from("practice_sessions").insert({
      owner_id: session.user.id,
      child_id: selectedChild.id,
      stage: selectedChild.stage,
      total_questions: total,
      correct_answers: correctCount,
      earned_stars: earned,
      duration_seconds: elapsedSeconds,
      games: [...new Set(gameQuestions.map((question) => question.game))],
    });
    if (sessionError) {
      setErrorMessage(`Your practice was played, but we couldn't save the session: ${sessionError.message}`);
      return;
    }

    const { data: updatedChild, error: childError } = await supabase
      .from("children")
      .update({
        stage: nextStage,
        accuracy,
        questions_answered_total: totalQuestions,
        questions_correct_total: totalCorrect,
        practice_minutes: selectedChild.practice_minutes + Math.ceil(elapsedSeconds / 60),
        streak: nextStreak,
        last_practice_on: today,
        stars_total: totalStars,
        unlocked_avatars: unlocked,
        unlocked_game_modes: unlockedModes,
        garden_coins: selectedChild.garden_coins + gardenCoinsEarned,
      })
      .eq("id", selectedChild.id)
      .select("*")
      .single();
    if (childError) {
      setErrorMessage(`The session was saved, but we couldn't update the family dashboard: ${childError.message}`);
      return;
    }

    setSelectedChild(updatedChild);
    setChildren((existing) => existing.map((item) => item.id === updatedChild.id ? updatedChild : item));
    setSummaryStars(earned);
    setSummaryCorrect(correctCount);
    setSummaryGardenCoins(gardenCoinsEarned);
    setCompletedChallenges((count) => count + 1);
    setStageUnlocked(advanced);
    setNewGameMode(newlyUnlockedMode);
    setScreen("summary");
  };

  const answerQuestion = async (option: CurriculumItem) => {
    if (!supabase || !session || !selectedChild || !currentQuestion || busy) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const correct = option.id === currentQuestion.item.id;
      const prior = reviews[currentQuestion.item.id];
      const nextReview: ReviewRecord = {
        item_id: currentQuestion.item.id,
        stage: selectedChild.stage,
        review_count: (prior?.review_count ?? 0) + 1,
        correct_count: (prior?.correct_count ?? 0) + (correct ? 1 : 0),
      };
      const { error } = await supabase.from("item_reviews").upsert({
        owner_id: session.user.id,
        child_id: selectedChild.id,
        ...nextReview,
      }, { onConflict: "child_id,item_id" });
      if (error) throw error;

      setReviews((existing) => ({ ...existing, [nextReview.item_id]: nextReview }));
      setFamilyReviews((existing) => ({
        ...existing,
        [selectedChild.id]: { ...(existing[selectedChild.id] ?? {}), [nextReview.item_id]: nextReview },
      }));
      const count = correctAnswers + (correct ? 1 : 0);
      setCorrectAnswers(count);
      setLastAnswerCorrect(correct);
      setMascotLine(correct
        ? mascotPraise[Math.floor(Math.random() * mascotPraise.length)]
        : mascotEncouragement[Math.floor(Math.random() * mascotEncouragement.length)]);
      if ("vibrate" in navigator) navigator.vibrate?.(correct ? [30, 20, 45] : 20);
      const nextIndex = questionIndex + 1;
      if (nextIndex >= gameQuestions.length) {
        const started = Number(sessionStorage.getItem("kg-session-start") ?? Date.now());
        await finishSession(count, Math.max(30, Math.floor((Date.now() - started) / 1000)));
      }
    } catch (error: unknown) {
      setErrorMessage(`Couldn't save this answer: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const beginQuest = () => {
    sessionStorage.setItem("kg-session-start", String(Date.now()));
    startSession();
  };

  const checkPronunciation = () => {
    if (!currentQuestion) return;
    const browserWindow = window as BrowserSpeechWindow;
    const Recognition = browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechCheckMessage("This browser doesn't offer Hebrew microphone recognition. Say it out loud, then tap “I said it!”");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "he-IL";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.replace(/\s/g, "");
      const target = currentQuestion.item.text.replace(/\s/g, "");
      if (transcript && (transcript.includes(target) || target.includes(transcript))) {
        setSpeechCheckMessage("The garden heard you! 🌱");
        void answerQuestion(currentQuestion.item);
      } else {
        setSpeechCheckMessage("We couldn't match that sound. You can try again or tap “I said it!”");
      }
    };
    recognition.onerror = (event) => {
      setSpeechCheckMessage(event.error === "not-allowed"
        ? "Microphone permission is off. You can still say it and tap “I said it!”"
        : "The microphone check didn't work this time. Use “I said it!” instead.");
    };
    setSpeechCheckMessage("Listening for Hebrew...");
    try {
      recognition.start();
    } catch (error: unknown) {
      setSpeechCheckMessage(`Microphone couldn't start: ${getErrorMessage(error)}`);
    }
  };

  const selectAvatar = async (avatar: string) => {
    if (!supabase || !selectedChild || !(selectedChild.unlocked_avatars ?? [avatars[0]]).includes(avatar)) return;
    try {
      const { data, error } = await supabase
        .from("children")
        .update({ avatar })
        .eq("id", selectedChild.id)
        .select("*")
        .single();
      if (error) throw error;
      setSelectedChild(data);
      setChildren((existing) => existing.map((child) => child.id === data.id ? data : child));
    } catch (error: unknown) {
      setErrorMessage(`Couldn't change the avatar: ${getErrorMessage(error)}`);
    }
  };

  const buyGardenResource = async (resource: GardenResource) => {
    if (!supabase || !selectedChild || busy) return;
    if (completedChallenges < resource.requiredChallenges) {
      setErrorMessage("Finish more reading challenges to unlock this resource.");
      return;
    }
    if (selectedChild.garden_coins < resource.cost) {
      setErrorMessage("Finish another reading challenge to earn more garden coins.");
      return;
    }

    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc("buy_garden_resource", {
        p_child_id: selectedChild.id,
        p_resource_id: resource.id,
      });
      if (error) throw error;

      const updatedChild = {
        ...selectedChild,
        garden_coins: selectedChild.garden_coins - resource.cost,
        garden_items: [...selectedChild.garden_items, resource.id],
      };
      setSelectedChild(updatedChild);
      setChildren((existing) => existing.map((child) => child.id === updatedChild.id ? updatedChild : child));
      setNotice(`${resource.name} added to your ${resource.area}!`);
    } catch (error: unknown) {
      setErrorMessage(`Couldn't buy that resource: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const installApp = async () => {
    if (!installPrompt) {
      setNotice("Use your browser's menu and choose Add to Home Screen or Install app.");
      setShowAudioHelp(true);
      return;
    }
    const prompt = installPrompt as Event & { prompt?: () => Promise<void> };
    try {
      if (prompt.prompt) await prompt.prompt();
      setInstallPrompt(null);
    } catch (error: unknown) {
      setErrorMessage(`Couldn't open the install prompt: ${getErrorMessage(error)}`);
    }
  };

  const renderSetup = () => (
    <main className="setup-card">
      <div className="brand-mark">א</div>
      <p className="eyebrow">One aleph at a time</p>
      <h1>Welcome to <span>Kriah Garden</span></h1>
      <p className="lead">A bright little reading adventure for your family is almost ready.</p>
      <div className="callout">
        <strong>The family account and cloud save are being set up.</strong>
        <p>Ask the grown-up managing this app to finish its private connection before creating a family account.</p>
      </div>
      <p className="muted small">No family data is stored until setup is complete.</p>
    </main>
  );

  if (!isSupabaseConfigured) {
    return <div className="site-shell"><DecorativeGarden />{renderSetup()}</div>;
  }

  if (loading) {
    return <div className="site-shell"><DecorativeGarden /><main className="loading-card"><span className="spinner" />Opening the garden...</main></div>;
  }

  if (!session) {
    return (
      <div className="site-shell">
        <DecorativeGarden />
        <header className="topbar"><Brand /><a className="quiet-link" href="#parent-login">For grown-ups</a></header>
        <main className="auth-layout">
          <section className="hero-copy">
            <p className="eyebrow">A little practice. A lot of magic.</p>
            <h1>Hebrew reading,<br /><span>one game at a time.</span></h1>
            <p className="lead">A silly, joyful place to grow from aleph beis to real reading—one tiny win at a time.</p>
            <div className="hero-perks"><span>🌱 Bite-size quests</span><span>⭐ Happy progress</span><span>👨‍👩‍👧‍👦 One family account</span></div>
            <div className="hero-letters" lang="he" dir="rtl">א ב ג ד ה ו ז ח ט</div>
          </section>
          <section className="auth-card" id="parent-login">
            <div className="auth-icon">🌼</div>
            <p className="eyebrow">Parent garden gate</p>
            <h2>{authMode === "signup" ? "Create your family account" : "Welcome back!"}</h2>
            <p className="muted">Every child gets a profile. No child email or password needed.</p>
            <form onSubmit={handleAuth} className="stack-form">
              <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
              <label>Password<input name="password" type="password" autoComplete={authMode === "signup" ? "new-password" : "current-password"} minLength={8} required placeholder="At least 8 characters" /></label>
              <button className="button button-primary full" type="submit" disabled={busy}>{busy ? "One moment..." : authMode === "signup" ? "Create parent account" : "Sign in"}</button>
            </form>
            <p className="switch-auth">{authMode === "signup" ? "Already have an account?" : "New to Kriah Garden?"}{" "}
              <button className="text-button" onClick={() => { setErrorMessage(""); setAuthMode(authMode === "signup" ? "login" : "signup"); }}>
                {authMode === "signup" ? "Sign in" : "Create one"}
              </button>
            </p>
            {notice && <p className="notice" role="status">{notice}</p>}
            {errorMessage && <p className="error" role="alert">{errorMessage}</p>}
          </section>
        </main>
        <footer className="footer-note">A few minutes a day. One aleph at a time. 🌻</footer>
      </div>
    );
  }

  return (
    <div className="site-shell">
      <DecorativeGarden />
      <header className="topbar">
        <div className="brand-button"><Brand /></div>
        <div className="topbar-actions">
          {screen !== "parent" && <button className="quiet-link" onClick={() => setShowParentGate(true)}>🔒 Grown-ups</button>}
          <button className="quiet-link" onClick={() => void installApp()}>{installPrompt ? "Install app" : "Get the app"}</button>
          {screen === "parent" && <button className="quiet-link" onClick={() => void signOut()} disabled={busy}>Sign out</button>}
        </div>
      </header>

      <main className="page-content">
        {errorMessage && !showParentGate && <div className="error-banner" role="alert">{errorMessage}<button onClick={() => setErrorMessage("")} aria-label="Dismiss">×</button></div>}
        {notice && <div className="notice-banner" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}

        {screen === "parent" && (
          <>
            <section className="welcome-row">
              <div><p className="eyebrow">Your family garden</p><h1>Look who's ready to play?</h1><p className="muted">Every little practice helps something wonderful grow.</p></div>
              <div className="sun-badge">☀️<span>Shine<br />today!</span></div>
            </section>

            {!audioAvailable && (
              <section className="voice-warning">
                <span className="warning-icon">🔊</span>
                <div><strong>No Hebrew voice found on this device yet.</strong><p>We won't play Hebrew with the wrong voice. Set up a Hebrew voice to hear prompts, or let your child tap the letters to practice silently.</p></div>
                <button className="button button-light" onClick={() => setShowAudioHelp((open) => !open)}>Voice setup</button>
              </section>
            )}
            {showAudioHelp && <AudioHelp onClose={() => setShowAudioHelp(false)} />}

            <section className="kid-play-launch">
              <span className="big-emoji" aria-hidden="true">🎒</span>
              <div>
                <p className="eyebrow">Kids can play on their own</p>
                <h2>Ready, readers?</h2>
                <p>After a grown-up signs in, kids can pick their own name and start a quest—no parent help needed.</p>
              </div>
              <button className="button button-primary" onClick={() => setScreen("kidPicker")}>Choose a reader</button>
            </section>

            <section className="children-section">
              <div className="section-heading"><div><p className="eyebrow">Growing together</p><h2>Your readers</h2></div><span className="count-pill">{children.length} {children.length === 1 ? "reader" : "readers"}</span></div>
              <div className="child-grid">
                {children.map((child) => {
                  const stage = curriculum[child.stage] ?? curriculum[0];
                  const childReviews = familyReviews[child.id] ?? {};
                  const mastered = stage.items.filter((item) => (childReviews[item.id]?.review_count ?? 0) >= 25).length;
                  return (
                    <article className="child-card" key={child.id}>
                      <div className="child-card-top"><div className="avatar avatar-large">{child.avatar}</div><span className="stage-tag">Stage {child.stage + 1}</span></div>
                      <h3>{child.name}</h3>
                      <p className="child-stage">{stage.title}</p>
                      <div className="progress-line"><span style={{ width: `${stage.items.length ? Math.round((mastered / stage.items.length) * 100) : 0}%` }} /></div>
                      <p className="progress-caption">{mastered} of {stage.items.length} items reviewed 25 times</p>
                      <div className="stats-row"><span>⭐ {child.stars_total}</span><span>🔥 {child.streak} day streak</span><span>🎯 {Math.round(child.accuracy)}%</span><span>⏱️ {child.practice_minutes}m</span></div>
                      <button className="button button-primary full" onClick={() => void openChild(child)} disabled={busy}>Let's play <span aria-hidden="true">→</span></button>
                      <div className="parent-controls">
                        <label htmlFor={`stage-${child.id}`}>Set level</label>
                        <select id={`stage-${child.id}`} value={child.stage} onChange={(event) => void updateStage(child, Number(event.target.value))}>
                          {curriculum.map((item, index) => <option value={index} key={item.id}>{item.shortTitle}</option>)}
                        </select>
                      </div>
                    </article>
                  );
                })}
                <AddChildCard busy={busy} onSubmit={createChild} />
              </div>
            </section>
            <section className="parent-footer"><div><span className="big-emoji">🌱</span><div><h3>Small steps grow big readers.</h3><p>Your child can play on this shared device—just tap their avatar to begin.</p></div></div><button className="quiet-link" onClick={() => setShowAudioHelp((open) => !open)}>Audio & install help</button></section>
          </>
        )}

        {screen === "kidPicker" && (
          <section className="kid-picker">
            <p className="eyebrow">Pick your own picture</p>
            <h1>Who's playing?</h1>
            <p className="lead">Tap your name to start your garden quest. You can play all by yourself!</p>
            {children.length > 0
              ? <div className="kid-picker-grid">
                {children.map((child) => (
                  <button className="kid-profile-card" key={child.id} onClick={() => void openChild(child)} disabled={busy}>
                    <span className="kid-profile-avatar" aria-hidden="true">{child.avatar}</span>
                    <strong>{child.name}</strong>
                    <span className="kid-profile-action">Tap to play <span aria-hidden="true">→</span></span>
                  </button>
                ))}
              </div>
              : <p className="kid-picker-empty">No reader yet. Ask a grown-up to add your name first.</p>}
            <button className="grownup-area-link" onClick={() => setShowParentGate(true)}>🔒 Grown-up area</button>
          </section>
        )}

        {screen === "child" && selectedChild && (
          <section className="child-home">
            <button className="back-link" onClick={() => setScreen("kidPicker")}>← Choose another reader</button>
            <header className="child-home-heading">
              <span className="child-heading-avatar" aria-hidden="true">{selectedChild.avatar}</span>
              <div><p className="eyebrow">Welcome back, gardener</p><h1>Hi, {selectedChild.name}!</h1><p>Read, play, and watch your world grow.</p></div>
            </header>
            <section className="garden-world" aria-labelledby="garden-world-title">
              <div className="world-sky" aria-hidden="true">
                <span className="world-sun">☀️</span><span className="world-cloud cloud-one">☁️</span><span className="world-cloud cloud-two">☁️</span>
                <span className="world-tree tree-one">🌳</span><span className="world-tree tree-two">🌲</span>
              </div>
              <div className="world-heading">
                <div><p className="eyebrow">Your growing world</p><h2 id="garden-world-title">Garden today. Farm tomorrow.</h2></div>
                <div className="coin-purse" aria-label={`${selectedChild.garden_coins} garden coins`}>
                  <span aria-hidden="true">🪙</span><strong>{selectedChild.garden_coins}</strong><small>garden coins</small>
                </div>
              </div>
              <div className="world-land">
                <section className="world-biome garden-biome" aria-label="Your garden plots">
                  <div className="biome-heading"><span aria-hidden="true">🌼</span><div><h3>My garden</h3><small>{gardenPlants.length} things growing</small></div></div>
                  <div className="planting-bed">
                    {Array.from({ length: 6 }, (_, index) => {
                      const plant = gardenPlants[index];
                      return <div className={`plant-plot ${plant ? "plot-planted" : ""}`} key={`garden-plot-${index}`} title={plant?.name ?? "An open garden plot"}>
                        <span aria-hidden="true">{plant?.emoji ?? "🌱"}</span><small>{plant?.name ?? "Open plot"}</small>
                      </div>;
                    })}
                  </div>
                </section>
                <section className={`world-biome farm-biome ${farmUnlocked ? "farm-open" : "farm-closed"}`} aria-label={farmUnlocked ? "Your farm fields" : "Farm fields, locked"}>
                  <div className="biome-heading"><span aria-hidden="true">{farmUnlocked ? "🚜" : "🔒"}</span><div><h3>{farmUnlocked ? "My farm" : "Future farm"}</h3><small>{farmUnlocked ? `${farmCrops.length} crops growing` : "Open after 5 reading quests"}</small></div></div>
                  {farmUnlocked
                    ? <div className="planting-bed farm-bed">
                      {Array.from({ length: 6 }, (_, index) => {
                        const crop = farmCrops[index];
                        return <div className={`plant-plot ${crop ? "plot-planted" : ""}`} key={`farm-plot-${index}`} title={crop?.name ?? "An open farm plot"}>
                          <span aria-hidden="true">{crop?.emoji ?? "🌾"}</span><small>{crop?.name ?? "Open field"}</small>
                        </div>;
                      })}
                    </div>
                    : <div className="farm-gate">
                      <span className="gate-lock" aria-hidden="true">🔒</span><span className="gate-fence" aria-hidden="true">🌿　🌿　🌿</span>
                      <p>Finish reading quests to open the farm!</p>
                    </div>}
                </section>
              </div>
              <div className="farm-trail">
                <div className="trail-heading"><strong>{farmUnlocked ? "Farm unlocked!" : "Reading quests open the farm"}</strong><span>{Math.min(completedChallenges, farmUnlockChallenges)} / {farmUnlockChallenges} quests</span></div>
                <div className="trail-steps" role="progressbar" aria-label="Reading quests until farm unlock" aria-valuemin={0} aria-valuemax={farmUnlockChallenges} aria-valuenow={Math.min(completedChallenges, farmUnlockChallenges)}>
                  {Array.from({ length: farmUnlockChallenges }, (_, index) => (
                    <span className={`trail-step ${index < completedChallenges ? "trail-done" : index === completedChallenges ? "trail-next" : ""}`} key={`trail-${index}`}>
                      <span aria-hidden="true">{index < completedChallenges ? "✓" : index + 1}</span>
                    </span>
                  ))}
                </div>
                <p>{farmUnlocked ? "Great reading! Pick a crop from the stand and plant your fields." : "Each Hebrew reading quest earns coins and brings you one step closer."}</p>
              </div>
            </section>
            <section className="quest-card reading-quest">
              <div className="reading-quest-copy">
                <p className="eyebrow">Your next garden mission</p>
                <h2>Read a little. Grow a lot.</h2>
                <p>Practice <strong>{currentStage.title}</strong> with 8 quick Hebrew reading games.</p>
                <div className="quest-learning">
                  <span aria-hidden="true">📖</span>
                  <div><strong>Learn it to grow it!</strong><small>Listen, spot the right letters, and earn at least 3 coins when you finish.</small></div>
                </div>
              </div>
              <div className="quest-reading-preview" lang="he" dir="rtl" aria-label={`Practice letters: ${currentStage.items.slice(0, 5).map((item) => item.label).join(", ")}`}>
                {currentStage.items.slice(0, 5).map((item) => <span key={item.id}>{item.text}</span>)}
              </div>
              <div className="reading-quest-footer">
                <div className="child-stats"><span>⭐ {selectedChild.stars_total}</span><span>🔥 {selectedChild.streak} day streak</span><span>🌱 {progressPercent}% level grown</span></div>
                <button className="button button-primary button-big" onClick={beginQuest}>Start my reading quest <span aria-hidden="true">→</span></button>
              </div>
            </section>
            <section className="resource-stand" aria-label="Garden resource stand">
              <div className="resource-shop">
                <div className="resource-shop-heading">
                  <div><p className="eyebrow">Spend your earned coins</p><h3>Resource stand</h3></div>
                  <span>Read to earn at least 3 coins per quest</span>
                </div>
                <div className="resource-grid">
                  {gardenResources.map((resource) => {
                    const challengesNeeded = Math.max(0, resource.requiredChallenges - completedChallenges);
                    const coinsNeeded = Math.max(0, resource.cost - selectedChild.garden_coins);
                    const locked = challengesNeeded > 0;
                    const canBuy = !locked && coinsNeeded === 0 && !busy;
                    return (
                      <article className={`resource-card ${locked ? "resource-locked" : ""}`} key={resource.id}>
                        <span className="resource-emoji" aria-hidden="true">{resource.emoji}</span>
                        <strong>{resource.name}</strong>
                        <p>{resource.description}</p>
                        <small>{locked
                          ? `Unlocks after ${resource.requiredChallenges} challenges`
                          : `${resource.cost} garden coins`}</small>
                        <button className="button button-light full" onClick={() => void buyGardenResource(resource)} disabled={!canBuy}>
                          {locked
                            ? `Complete ${challengesNeeded} more`
                            : coinsNeeded > 0 ? `Earn ${coinsNeeded} more coins` : `Buy · ${resource.cost} coins`}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>
            <div className="earned-avatars"><span>Pick your garden buddy:</span>{selectedChild.unlocked_avatars.map((avatar) => <button key={avatar} onClick={() => void selectAvatar(avatar)} aria-label={`Choose ${avatar}`} className={selectedChild.avatar === avatar ? "avatar-selected" : ""}>{avatar}</button>)}</div>
            <p className="mascot-line">🐸 {mascotLine}</p>
          </section>
        )}

        {screen === "play" && selectedChild && currentQuestion && (
          <section className="game-screen">
            <div className="game-header">
              <button className="round-button" onClick={() => setScreen("child")} aria-label="Pause and go back">←</button>
              <div className="question-track" aria-label={`Question ${questionIndex + 1} of ${gameQuestions.length}`}>
                {gameQuestions.map((_, index) => <span className={index < questionIndex ? "done" : index === questionIndex ? "current" : ""} key={index} />)}
              </div>
              <span className="question-count">{questionIndex + 1}/{gameQuestions.length}</span>
            </div>
            <div className="game-label">{gameLabels[currentQuestion.game]}</div>
            <p className="game-prompt">{promptFor(currentQuestion.game)}</p>
            <button className="sound-button" onClick={() => {
              const spoken = speakHebrew(currentQuestion.item.text);
              if (!spoken) setNotice("No Hebrew voice is available yet. Choose the matching tile to keep going.");
            }} aria-label="Play the Hebrew sound">🔊<span>Play sound</span><small>Tap again to replay</small></button>
            <button className="sound-hint-toggle" type="button" aria-pressed={showSoundHints} onClick={() => setShowSoundHints((visible) => !visible)}>
              {showSoundHints ? "Hide sound hints" : "Need help? Show sound hints"}
            </button>
            <div className={`answer-board answer-${currentQuestion.game}`} dir="rtl" lang="he">
              {currentQuestion.options.map((option) => (
                <button
                  className={`answer-tile ${option.emoji ? "answer-picture" : ""} ${lastAnswerCorrect === true && option.id === currentQuestion.item.id ? "answer-correct" : ""}`}
                  key={option.id}
                  onClick={() => void answerQuestion(option)}
                  disabled={busy || lastAnswerCorrect !== null}
                  aria-label={`${option.label}: ${option.text}`}
                >
                  {currentQuestion.game === "picture" && option.emoji && <span className="answer-emoji">{option.emoji}</span>}
                  <span>{currentQuestion.game === "picture" ? option.label : option.text}</span>
                  {showSoundHints && <small className="answer-sound-hint">{option.label}</small>}
                </button>
              ))}
            </div>
            {currentQuestion.game === "say" && <div className="speech-check"><button className="self-report" onClick={checkPronunciation} disabled={busy || lastAnswerCorrect !== null}>🎤 Try microphone</button><button className="self-report" onClick={() => void answerQuestion(currentQuestion.item)} disabled={busy || lastAnswerCorrect !== null}>I said it out loud!</button>{speechCheckMessage && <p role="status">{speechCheckMessage}</p>}</div>}
            <div className={`feedback ${lastAnswerCorrect === null ? "" : lastAnswerCorrect ? "feedback-good" : "feedback-gentle"}`} role="status" aria-live="polite">
              {lastAnswerCorrect !== null && <><span>{lastAnswerCorrect ? "✨" : "🌼"}</span><strong>{mascotLine}</strong><button className="button button-small" onClick={() => { setLastAnswerCorrect(null); setQuestionIndex((index) => index + 1); }}>Next!</button></>}
              {lastAnswerCorrect === null && <><span>🐸</span><span>{currentQuestion.game === "say" ? "Say it, then pick the matching one!" : "Pick the one that matches!"}</span></>}
            </div>
          </section>
        )}

        {screen === "summary" && selectedChild && (
          <section className="summary-screen">
            <div className="summary-confetti">🌟</div>
            <p className="eyebrow">Quest complete!</p>
            <h1>Look at you grow, {selectedChild.name}!</h1>
            <p className="lead">You got {summaryCorrect} out of {gameQuestions.length} right. The garden is cheering!</p>
            <div className="reward-card"><span>{selectedChild.avatar}</span><strong>+{summaryStars} stars</strong><span>🔥 {selectedChild.streak} day streak</span></div>
            <div className="garden-coin-reward">🪙 +{summaryGardenCoins} garden coins for your next garden upgrade!</div>
            {stageUnlocked && <p className="unlocked-note">🌈 You grew into {curriculum[selectedChild.stage].title}! Your next adventure is open.</p>}
            {newGameMode && <p className="unlocked-note">🎮 New game unlocked: {gameLabels[newGameMode]}!</p>}
            <p className="mascot-line">🐸 {mascotLine}</p>
            <div className="summary-actions"><button className="button button-primary button-big" onClick={() => setScreen("child")}>Back to my garden</button><button className="button button-light" onClick={() => setScreen("kidPicker")}>Choose another reader</button></div>
          </section>
        )}
      </main>
      {showParentGate && (
        <div className="modal-backdrop" role="presentation">
          <section className="parent-gate" role="dialog" aria-modal="true" aria-labelledby="parent-gate-title">
            <button className="modal-close" onClick={() => { setShowParentGate(false); setErrorMessage(""); }} aria-label="Close parent check">×</button>
            <div className="auth-icon">🔐</div>
            <p className="eyebrow">Grown-up gate</p>
            <h2 id="parent-gate-title">Ask a parent to continue</h2>
            <p className="muted">Enter the parent account password to open family progress and settings.</p>
            <form className="stack-form" onSubmit={handleParentGate}>
              <label>Parent password<input name="parentPassword" type="password" autoComplete="current-password" required /></label>
              <button className="button button-primary full" type="submit" disabled={busy}>{busy ? "Checking..." : "Open parent area"}</button>
            </form>
            {errorMessage && <p className="error" role="alert">{errorMessage}</p>}
          </section>
        </div>
      )}
      <footer className="footer-note">A few minutes a day. One aleph at a time. 🌻</footer>
    </div>
  );
}

function promptFor(game: GameId): string {
  switch (game) {
    case "hear": return "Listen to the sound. Tap the one you hear.";
    case "build": return "Listen, then tap the matching sound.";
    case "pots": return "Feed the pot with the sound you hear!";
    case "copycat": return "Listen to the bird. Find the same sound!";
    case "memory": return "Find the match for the sound you hear.";
    case "say": return "Say the sound, then tap its match.";
    case "picture": return "Which picture matches this word?";
  }
}

function Brand() {
  return <span className="brand"><span className="brand-mark">א</span><span>Kriah <strong>Garden</strong></span></span>;
}

function DecorativeGarden() {
  return <div className="garden-decor" aria-hidden="true"><span className="decor-flower flower-a">✿</span><span className="decor-flower flower-b">✿</span><span className="decor-leaf leaf-a">☘</span><span className="decor-leaf leaf-b">☘</span></div>;
}

function AddChildCard({ busy, onSubmit }: { busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return (
    <article className="add-child-card">
      <div className="add-child-icon">＋</div>
      <h3>Add a reader</h3>
      <p className="muted">A new little learner can have their own avatar and progress.</p>
      <form className="add-child-form" onSubmit={onSubmit}>
        <label>Name<input name="childName" required maxLength={32} placeholder="Reader's name" /></label>
        <label>Pick an avatar<div className="avatar-picker">
          {avatars.map((avatar, index) => <label className="avatar-choice" key={avatar}><input type="radio" name="avatar" value={avatar} defaultChecked={index === 0} /><span>{avatar}</span></label>)}
        </div></label>
        <button className="button button-light full" type="submit" disabled={busy}>{busy ? "Saving..." : "Add to my family"}</button>
      </form>
    </article>
  );
}

function AudioHelp({ onClose }: { onClose: () => void }) {
  return (
    <section className="audio-help">
      <div className="section-heading"><div><p className="eyebrow">Make Hebrew sounds bloom</p><h2>Set up a Hebrew voice</h2></div><button className="round-button" onClick={onClose} aria-label="Close voice setup">×</button></div>
      <p className="muted">Kriah Garden uses your device's built-in Hebrew speech voice. Menu labels vary a little by device and version; search Settings for “Text-to-speech” or “Voices” if you don't see the exact path.</p>
      <div className="platform-grid">
        <article><strong>🤖 Android</strong><p>Settings → Accessibility (or General management) → Text-to-speech output → Preferred engine / language → install a Hebrew voice. Then close and reopen the browser.</p></article>
        <article><strong>🍎 iPhone & iPad</strong><p>Settings → Accessibility → Spoken Content → Voices → Hebrew. Download a Hebrew voice if one is offered, then reopen Safari.</p></article>
        <article><strong>💻 macOS</strong><p>System Settings → Accessibility → Spoken Content → System Voice → Manage Voices. Add Hebrew if available, then reopen your browser.</p></article>
        <article><strong>🪟 Windows</strong><p>Settings → Time & language → Language & region / Speech. Add Hebrew speech features if offered, then check the browser's available voices. Availability varies by Windows version.</p></article>
      </div>
      <p className="small muted">If your device doesn't offer Hebrew speech, you can still practice by tapping the answer tiles. We never substitute an unrelated language for Hebrew.</p>
      <div className="install-help"><strong>Put Kriah Garden on the home screen</strong><p>Android/Chrome: browser menu → Install app or Add to Home screen. iPhone/iPad: Safari Share → Add to Home Screen. Desktop: use the browser's install icon or menu. Keep the site open once while online so the app shell can be cached.</p></div>
    </section>
  );
}
