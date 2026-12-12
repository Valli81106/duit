import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import Minus from "lucide-react-native/icons/minus";
import X from "lucide-react-native/icons/x";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Flame from "lucide-react-native/icons/flame";
import ListChecks from "lucide-react-native/icons/list-checks";
import Logo from "../../assets/branding/duitlogo.svg";
import { GradientBackground, palette } from "./GradientBackground";
import { LifeWheel } from "./LifeWheel";
import { BackupControl } from "../cloud/BackupControl";
import {
  getYearPlan,
  saveYearPlan,
  YearPlan,
  getLifeReviews,
  saveLifeReview,
  initialSections,
  LifeSection,
  LifeReview,
  WHEEL_COLORS,
  nextReviewDate,
} from "../storage/profile";
import { getLongestHabitStreak } from "../storage/habits";
import { getCompletedTaskCount } from "../storage/taskLedger";
import { makeId } from "../storage/tasks";

export default function ProfileScreen() {
  const { reviewWheel } = useLocalSearchParams<{ reviewWheel?: string }>();
  const prompted = useRef<string | undefined>(undefined);
  const [plan, setPlan] = useState<YearPlan | null>(null);
  const [reviews, setReviews] = useState<LifeReview[]>([]);
  const [selected, setSelected] = useState(0);
  const [stats, setStats] = useState({ streak: 0, tasks: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [planDraft, setPlanDraft] = useState<YearPlan | null>(null);
  const [wheelDraft, setWheelDraft] = useState<LifeSection[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const generation = useRef(0),
    locked = useRef(false);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const [saved, history, streak, tasks] = await Promise.all([
        getYearPlan(),
        getLifeReviews(),
        getLongestHabitStreak(),
        getCompletedTaskCount(),
      ]);
      if (request !== generation.current) return;
      setPlan(saved);
      setReviews(history);
      setSelected(Math.max(0, history.length - 1));
      setStats({ streak, tasks });
    } catch {
      if (request === generation.current)
        setError("Could not load your profile. Retry to keep your data safe.");
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        generation.current++;
      };
    }, [load]),
  );
  const closeEditor = () => {
    if (!locked.current) {
      setPlanDraft(null);
      setWheelDraft(null);
      setSaveError("");
    }
  };
  const editPlan = () => {
    if (plan) {
      setPlanDraft({
        ...plan,
        goals: Array.from({ length: 5 }, (_, i) => plan.goals[i] ?? ""),
      });
      setSaveError("");
    }
  };
  const editWheel = () => {
    setWheelDraft(
      (reviews.at(-1)?.sections ?? initialSections()).map((section) => ({
        ...section,
      })),
    );
    setSaveError("");
  };
  useEffect(() => {
    if (!loading && !error && reviewWheel && prompted.current !== reviewWheel) {
      prompted.current = reviewWheel;
      editWheel();
    }
  }, [loading, error, reviewWheel]);
  const save = async () => {
    if (locked.current) return;
    locked.current = true;
    setSaving(true);
    setSaveError("");
    try {
      if (planDraft) {
        await saveYearPlan(planDraft);
        setPlan({
          ...planDraft,
          theme: planDraft.theme.trim(),
          goals: planDraft.goals.map((goal) => goal.trim()).filter(Boolean),
        });
        setPlanDraft(null);
      } else if (wheelDraft) {
        const review: LifeReview = {
          id: makeId(),
          reviewedOn: new Date().toISOString(),
          sections: wheelDraft.map((section) => ({
            ...section,
            name: section.name.trim(),
          })),
        };
        await saveLifeReview(review);
        setReviews((current) => [...current, review]);
        setSelected(reviews.length);
        setWheelDraft(null);
      }
    } catch {
      setSaveError("Could not save. Check your entries and try again.");
    } finally {
      locked.current = false;
      setSaving(false);
    }
  };
  const updateSection = (id: string, patch: Partial<LifeSection>) =>
    setWheelDraft(
      (current) =>
        current?.map((section) =>
          section.id === id ? { ...section, ...patch } : section,
        ) ?? null,
    );
  const review = reviews[selected],
    latest = reviews.at(-1),
    next = latest ? nextReviewDate(latest) : null;
  return (
    <GradientBackground home>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : error ? (
            <View style={styles.card}>
              <Text accessibilityRole="alert">{error}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void load()}
                style={styles.action}
              >
                <Text style={styles.actionText}>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.themeWrap}>
                <LinearGradient
                  colors={[palette.pink, "#E2BFDF"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.themeCard}
                >
                  <Text style={styles.eyebrow}>
                    This year in {plan?.year} I will
                  </Text>
                  <Text style={styles.themeText}>
                    {plan?.theme || "Choose your theme of the year"}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Edit theme and goals"
                    onPress={editPlan}
                    style={styles.edit}
                  >
                    <Pencil size={18} color="black" />
                  </Pressable>
                </LinearGradient>
                <View style={styles.badge}>
                  <Logo width={60} height={48} />
                </View>
              </View>
              <View style={[styles.card, styles.goalsCard]}>
                <View style={styles.titleRow}>
                  <Text style={styles.heading}>My Goals</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Edit goals"
                    onPress={editPlan}
                    style={styles.icon}
                  >
                    <Pencil size={18} color="black" />
                  </Pressable>
                </View>
                {plan?.goals.length ? (
                  plan.goals.map((goal, index) => (
                    <View key={index} style={styles.goalRow}>
                      <Text style={styles.goalNumber}>{index + 1}.</Text>
                      <Text style={styles.goalText}>{goal}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.hint}>
                    What matters to you this year? Add up to five goals.
                  </Text>
                )}
              </View>
              <View style={styles.stats}>
                <View style={[styles.stat, { backgroundColor: "#76DB86" }]}>
                  <View style={styles.numberRow}>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={styles.number}
                    >
                      {stats.streak}
                    </Text>
                    <Flame
                      size={29}
                      color="#A73713"
                      fill="#FFAE37"
                      strokeWidth={2.5}
                    />
                  </View>
                  <Text style={styles.statLabel}>day longest{"\n"}streak</Text>
                </View>
                <View style={[styles.stat, { backgroundColor: palette.pink }]}>
                  <View style={styles.numberRow}>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={styles.number}
                    >
                      {stats.tasks}
                    </Text>
                    <ListChecks size={29} color="#39162E" strokeWidth={2.5} />
                  </View>
                  <Text style={styles.statLabel}>tasks{"\n"}completed</Text>
                </View>
              </View>
              <View style={styles.wheelCard}>
                <View style={styles.titleRow}>
                  <Text style={styles.heading}>Wheel of Life</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      latest ? "Review Wheel of Life" : "Set up Wheel of Life"
                    }
                    onPress={editWheel}
                    style={styles.icon}
                  >
                    {latest ? (
                      <Pencil size={19} color="black" />
                    ) : (
                      <Plus size={22} color="black" />
                    )}
                  </Pressable>
                </View>
                <Text style={styles.hint}>
                  {latest
                    ? "A little check-in with every part of your life."
                    : "Start with six sections. Name them, pick colors, and rate each out of ten."}
                </Text>
                <View style={styles.wheel}>
                  <LifeWheel sections={review?.sections ?? initialSections()} />
                </View>
                {review && (
                  <>
                    <View style={styles.historyRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Previous wheel review"
                        disabled={selected === 0}
                        onPress={() => setSelected((current) => current - 1)}
                        style={[
                          styles.icon,
                          { opacity: selected === 0 ? 0.3 : 1 },
                        ]}
                      >
                        <ChevronLeft size={22} color="black" />
                      </Pressable>
                      <Text style={styles.historyDate}>
                        {new Date(review.reviewedOn).toLocaleDateString(
                          "en-GB",
                          { day: "numeric", month: "short", year: "numeric" },
                        )}
                        {"\n"}Review {selected + 1} of {reviews.length}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Next wheel review"
                        disabled={selected === reviews.length - 1}
                        onPress={() => setSelected((current) => current + 1)}
                        style={[
                          styles.icon,
                          {
                            opacity: selected === reviews.length - 1 ? 0.3 : 1,
                          },
                        ]}
                      >
                        <ChevronRight size={22} color="black" />
                      </Pressable>
                    </View>
                    <View style={styles.legend}>
                      {review.sections.map((section) => (
                        <Text
                          key={section.id}
                          style={[
                            styles.legendItem,
                            { borderColor: section.color },
                          ]}
                        >
                          {section.name} · {section.score}/10
                        </Text>
                      ))}
                    </View>
                  </>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={editWheel}
                  style={styles.action}
                >
                  <Text style={styles.actionText}>
                    {latest ? "Review my wheel" : "Create my wheel"}
                  </Text>
                </Pressable>
                {next && (
                  <Text
                    style={[
                      styles.hint,
                      { textAlign: "center", marginTop: 12 },
                    ]}
                  >
                    {next <= new Date()
                      ? "Your monthly review is due."
                      : `Next check-in: ${next.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}
                    {"\n"}You can review sooner. Every version is kept.
                  </Text>
                )}
              </View>
              <View style={styles.backup}>
                <BackupControl />
              </View>
            </>
          )}
        </ScrollView>
        <Modal
          visible={!!planDraft || !!wheelDraft}
          transparent
          animationType="slide"
          onRequestClose={closeEditor}
        >
          <KeyboardAvoidingView
            style={styles.overlay}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <Pressable
              accessibilityLabel="Close profile editor"
              disabled={saving}
              onPress={closeEditor}
              style={StyleSheet.absoluteFill}
            />
            <SafeAreaView edges={["bottom"]} style={styles.sheet}>
              <View style={styles.titleRow}>
                <Text style={styles.heading}>
                  {planDraft ? `Your ${planDraft.year}` : "Your Wheel of Life"}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close profile editor"
                  disabled={saving}
                  onPress={closeEditor}
                  style={styles.icon}
                >
                  <X size={22} color="black" />
                </Pressable>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {planDraft ? (
                  <>
                    <Text style={styles.fieldLabel}>Theme of the year</Text>
                    <TextInput
                      accessibilityLabel="Theme of the year"
                      value={planDraft.theme}
                      onChangeText={(theme) =>
                        setPlanDraft((current) =>
                          current ? { ...current, theme } : null,
                        )
                      }
                      maxLength={250}
                      editable={!saving}
                      placeholder="This year I will…"
                      style={styles.input}
                    />
                    <Text style={styles.fieldLabel}>My Goals · up to 5</Text>
                    {planDraft.goals.map((goal, index) => (
                      <TextInput
                        key={index}
                        accessibilityLabel={`Goal ${index + 1}`}
                        value={goal}
                        onChangeText={(value) =>
                          setPlanDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  goals: current.goals.map((goal, i) =>
                                    index === i ? value : goal,
                                  ),
                                }
                              : null,
                          )
                        }
                        maxLength={250}
                        editable={!saving}
                        placeholder={`Goal ${index + 1}`}
                        style={styles.input}
                      />
                    ))}
                    <Text style={styles.hint}>
                      Leave any unused goals blank.
                    </Text>
                  </>
                ) : (
                  wheelDraft && (
                    <>
                      <View style={styles.titleRow}>
                        <Text style={styles.fieldLabel}>
                          Sections · {wheelDraft.length}
                        </Text>
                        <View style={styles.countButtons}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Remove last wheel section"
                            disabled={saving || wheelDraft.length <= 2}
                            onPress={() =>
                              setWheelDraft((current) => current!.slice(0, -1))
                            }
                            style={[
                              styles.icon,
                              { opacity: wheelDraft.length <= 2 ? 0.3 : 1 },
                            ]}
                          >
                            <Minus size={22} color="black" />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Add wheel section"
                            disabled={saving || wheelDraft.length >= 12}
                            onPress={() =>
                              setWheelDraft((current) => [
                                ...current!,
                                {
                                  id: makeId(),
                                  name: `Section ${current!.length + 1}`,
                                  color:
                                    WHEEL_COLORS[
                                      current!.length % WHEEL_COLORS.length
                                    ],
                                  score: 0,
                                },
                              ])
                            }
                            style={[
                              styles.icon,
                              { opacity: wheelDraft.length >= 12 ? 0.3 : 1 },
                            ]}
                          >
                            <Plus size={22} color="black" />
                          </Pressable>
                        </View>
                      </View>
                      <Text style={styles.hint}>
                        Choose 2–12 sections and a level from 0–10. Tap a ring
                        to fill it, or use the level buttons below.
                      </Text>
                      <View style={styles.wheel}>
                        <LifeWheel
                          sections={wheelDraft}
                          onScore={
                            saving
                              ? undefined
                              : (id, score) => updateSection(id, { score })
                          }
                        />
                      </View>
                      {wheelDraft.map((section, index) => (
                        <View key={section.id} style={styles.sectionEditor}>
                          <TextInput
                            accessibilityLabel={`Wheel section ${index + 1} name`}
                            value={section.name}
                            onChangeText={(name) =>
                              updateSection(section.id, { name })
                            }
                            maxLength={24}
                            editable={!saving}
                            style={styles.input}
                          />
                          <View style={styles.titleRow}>
                            <Text style={styles.fieldLabel}>
                              Level {section.score}/10
                            </Text>
                            <View style={styles.countButtons}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Decrease level for section ${index + 1}`}
                                disabled={saving || section.score === 0}
                                onPress={() =>
                                  updateSection(section.id, {
                                    score: section.score - 1,
                                  })
                                }
                                style={styles.icon}
                              >
                                <Minus size={20} color="black" />
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Increase level for section ${index + 1}`}
                                disabled={saving || section.score === 10}
                                onPress={() =>
                                  updateSection(section.id, {
                                    score: section.score + 1,
                                  })
                                }
                                style={styles.icon}
                              >
                                <Plus size={20} color="black" />
                              </Pressable>
                            </View>
                          </View>
                          <View style={styles.colors}>
                            {WHEEL_COLORS.map((color) => (
                              <Pressable
                                key={color}
                                accessibilityRole="button"
                                accessibilityLabel={`Section ${index + 1} color ${color}`}
                                accessibilityState={{
                                  selected: section.color === color,
                                }}
                                disabled={saving}
                                onPress={() =>
                                  updateSection(section.id, { color })
                                }
                                style={[
                                  styles.color,
                                  {
                                    backgroundColor: color,
                                    borderWidth:
                                      section.color === color ? 3 : 0,
                                  },
                                ]}
                              />
                            ))}
                          </View>
                        </View>
                      ))}
                      <Text style={styles.hint}>
                        Saving creates a dated review. Earlier reviews stay
                        unchanged.
                      </Text>
                    </>
                  )
                )}
                {!!saveError && (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {saveError}
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    planDraft ? "Save theme and goals" : "Save wheel review"
                  }
                  disabled={
                    saving ||
                    !!wheelDraft?.some((section) => !section.name.trim())
                  }
                  onPress={() => void save()}
                  style={[
                    styles.action,
                    { marginBottom: 24, opacity: saving ? 0.5 : 1 },
                  ]}
                >
                  <Text style={styles.actionText}>
                    {saving ? "Saving…" : "Save"}
                  </Text>
                </Pressable>
              </ScrollView>
            </SafeAreaView>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    </GradientBackground>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 26,
    paddingBottom: 130,
    gap: 26,
  },
  themeWrap: { marginBottom: 26 },
  themeCard: {
    padding: 20,
    paddingRight: 48,
    minHeight: 140,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "white",
    boxShadow: "0px 0px 24px 5px rgba(255,255,255,0.65)",
  },
  eyebrow: { fontFamily: "DMSans_500Medium", fontSize: 13, marginBottom: 14 },
  themeText: { fontFamily: "DMSans_500Medium", fontSize: 29, color: "black" },
  edit: {
    position: "absolute",
    top: 10,
    right: 8,
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "black",
    bottom: -43,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  card: { padding: 22, borderRadius: 24, backgroundColor: "#CEE9FF" },
  goalsCard: { minHeight: 190 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heading: {
    fontFamily: "DMSans_500Medium",
    fontSize: 21,
    color: "black",
    flexShrink: 1,
  },
  icon: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  goalRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  goalNumber: { fontFamily: "DMSans_700Bold", fontSize: 17 },
  goalText: {
    fontFamily: "DMSans_400Regular",
    fontSize: 17,
    flex: 1,
    lineHeight: 24,
  },
  hint: {
    fontFamily: "DMSans_400Regular",
    fontSize: 13,
    lineHeight: 20,
    color: "#30435B",
  },
  stats: { flexDirection: "row", gap: 20, paddingHorizontal: 12 },
  stat: { flex: 1, borderRadius: 14, padding: 18 },
  numberRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  number: {
    fontFamily: "DMSans_500Medium",
    fontSize: 48,
    color: "black",
    flexShrink: 1,
  },
  statLabel: { fontFamily: "DMSans_500Medium", fontSize: 18, lineHeight: 23 },
  wheelCard: { padding: 14, borderRadius: 24, backgroundColor: "#FFFFFF75" },
  wheel: { width: "100%", aspectRatio: 1 },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  historyDate: {
    fontFamily: "DMSans_500Medium",
    textAlign: "center",
    fontSize: 13,
    lineHeight: 20,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginVertical: 12,
  },
  legendItem: {
    fontFamily: "DMSans_400Regular",
    fontSize: 12,
    borderLeftWidth: 4,
    paddingLeft: 6,
  },
  action: {
    alignSelf: "center",
    backgroundColor: "black",
    borderRadius: 26,
    minHeight: 44,
    paddingHorizontal: 24,
    paddingVertical: 12,
    marginTop: 18,
  },
  actionText: { color: "white", fontFamily: "DMSans_500Medium", fontSize: 16 },
  backup: { borderRadius: 20, backgroundColor: "#FFFFFF90", padding: 6 },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#0005" },
  sheet: {
    maxHeight: "92%",
    backgroundColor: "#EEF7FF",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    padding: 20,
  },
  fieldLabel: {
    fontFamily: "DMSans_500Medium",
    fontSize: 16,
    marginVertical: 12,
  },
  input: {
    backgroundColor: "white",
    borderRadius: 20,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 12,
    fontFamily: "DMSans_400Regular",
    fontSize: 16,
    color: "black",
  },
  countButtons: { flexDirection: "row", gap: 4 },
  sectionEditor: {
    borderTopWidth: 1,
    borderTopColor: "#C4D7E6",
    paddingTop: 18,
    marginBottom: 16,
  },
  colors: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  color: { width: 32, height: 32, borderRadius: 18, borderColor: "#15213B" },
  error: { color: "#972549", fontFamily: "DMSans_500Medium", marginTop: 12 },
});
