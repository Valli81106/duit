import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import CirclePlus from "lucide-react-native/icons/circle-plus";
import X from "lucide-react-native/icons/x";
import type { LucideIcon } from "lucide-react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Logo from "../../../assets/branding/duitlogo.svg";
import {
  GradientBackground,
  palette,
} from "../../components/GradientBackground";
import {
  createDraft,
  finishOnboarding,
  loadDraft,
  OnboardingData,
  saveDraft,
} from "../../storage/setup";

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const EVENT_COLORS = ["#C82D39", "#FD85DF", "#0892FF", "#2E9066", "#A46BE5"];
const TITLES = [
  "",
  "Hi there, what do we call you?",
  "The first thing for duit is to plan ahead.",
  "What habits do you want to include in your life",
  "",
  "",
];
function DeveloperSkip({ disabled = false }: { disabled?: boolean }) {
  if (!__DEV__) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Skip onboarding for developer review"
      disabled={disabled}
      onPress={() => router.replace("/(tabs)/home")}
      style={styles.developerSkip}
    >
      <Text style={styles.developerSkipText}>Developer · Skip onboarding</Text>
      <ArrowRight size={16} color={palette.ink} />
    </Pressable>
  );
}
function Pill({
  children,
  onPress,
  disabled = false,
  light = false,
  label,
  icon: Icon,
}: {
  children?: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  light?: boolean;
  label?: string;
  icon?: LucideIcon;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        label ?? (typeof children === "string" ? children : undefined)
      }
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        styles.pill,
        light && styles.lightPill,
        !children && styles.iconPill,
        { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      {!!children && (
        <Text style={[styles.pillText, light && { color: palette.ink }]}>
          {children}
        </Text>
      )}
      {Icon && (
        <Icon size={children ? 20 : 22} color={light ? palette.ink : "white"} />
      )}
    </Pressable>
  );
}
function Field({
  value,
  onChangeText,
  placeholder,
  label,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  label: string;
}) {
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#858B97"
      selectionColor={palette.blue}
      maxLength={250}
      style={styles.input}
    />
  );
}
export default function WelcomeScreen() {
  const { width } = useWindowDimensions();
  const subtitleSize = Math.min(20, (width - 40) / 18);
  const headingSize = Math.min(29, (width - 48) / 12.3);
  const [data, setData] = useState<OnboardingData>(createDraft);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [complete, setComplete] = useState(false);
  const [month, setMonth] = useState(new Date().getMonth());
  const [year, setYear] = useState(new Date().getFullYear());
  const [day, setDay] = useState<number | null>(null);
  const [eventName, setEventName] = useState("");
  const [eventColor, setEventColor] = useState(EVENT_COLORS[0]);
  const [addingEvent, setAddingEvent] = useState(false);
  const writeQueue = useRef<Promise<unknown>>(Promise.resolve());
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const step = data.step;
  const update = (patch: Partial<OnboardingData>) =>
    setData((previous) => ({ ...previous, ...patch }));
  const enqueueSave = (snapshot: OnboardingData) => {
    const pending = writeQueue.current
      .catch(() => {})
      .then(() => saveDraft(snapshot));
    writeQueue.current = pending;
    return pending;
  };
  const restoreDraft = async () => {
    setError("");
    setLoadFailed(false);
    try {
      const saved = await loadDraft();
      setData({
        ...saved,
        step: __DEV__ ? 0 : Math.min(5, Math.max(0, saved.step)),
      });
      setReady(true);
    } catch {
      setLoadFailed(true);
      setError(
        "Your saved setup could not be loaded. Retry to keep your answers safe.",
      );
    }
  };
  useEffect(() => {
    void restoreDraft();
  }, []);
  useEffect(() => {
    if (!ready || complete) return;
    const timer = setTimeout(() => {
      enqueueSave(data)
        .then(() => setError(""))
        .catch(() => setError("Could not save your draft. Please try again."));
    }, 350);
    return () => clearTimeout(timer);
  }, [data, ready, complete]);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      if (busy || complete) return true;
      if (step > 0) {
        update({ step: step - 1 });
        return true;
      }
      return false;
    });
    return () => handler.remove();
  }, [step, busy, complete]);
  const next = async () => {
    if (busy) return;
    if (step === 1 && !data.name.trim()) {
      setError("Tell us your name to continue.");
      return;
    }
    if (
      step === 3 &&
      data.habits
        .slice(0, 3)
        .some((habit) => habit.name.trim() && !habit.days.length)
    ) {
      setError(
        "Choose at least one weekday for each habit, or clear it to skip.",
      );
      return;
    }
    if (step === 2 && eventName.trim()) {
      setError("Add your event before continuing, or cancel it.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const snapshot = { ...data, step: Math.min(step + 1, 5) };
      await enqueueSave(snapshot);
      if (step === 5) {
        await finishOnboarding(data);
        setComplete(true);
      } else setData(snapshot);
    } catch {
      setError(
        "Could not save your answers. Your screen is unchanged—please retry.",
      );
    } finally {
      setBusy(false);
    }
  };
  const shiftMonth = (offset: number) => {
    const date = new Date(year, month + offset, 1);
    setMonth(date.getMonth());
    setYear(date.getFullYear());
    setDay(null);
  };
  const addEvent = () => {
    if (!day || !eventName.trim()) {
      setError("Choose a day and enter an event name.");
      return;
    }
    update({
      events: [
        ...data.events,
        {
          id: `event-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          day,
          month: month + 1,
          year,
          name: eventName.trim(),
          color: eventColor,
        },
      ],
    });
    setEventName("");
    setAddingEvent(false);
    setError("");
  };
  if (!ready)
    return (
      <GradientBackground>
        <SafeAreaView style={styles.loading}>
          {loadFailed ? (
            <>
              <Text style={styles.error}>{error}</Text>
              <Pill onPress={restoreDraft} icon={ArrowRight}>
                Retry
              </Pill>
            </>
          ) : (
            <ActivityIndicator color="white" />
          )}
        </SafeAreaView>
      </GradientBackground>
    );
  if (complete)
    return (
      <GradientBackground flow>
        <SafeAreaView style={styles.success}>
          <Text style={styles.successText}>
            All set{"\n"}Get your life{"\n"}together
          </Text>
          <View style={styles.successAction}>
            <Pill
              icon={ArrowRight}
              onPress={() => router.replace("/(tabs)/home")}
            >
              Let’s duit
            </Pill>
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  if (step === 0)
    return (
      <GradientBackground welcome>
        <SafeAreaView style={styles.welcome}>
          <View style={styles.welcomeContent}>
            <Logo width={205} height={155} />
            <Text style={styles.welcomeTitle}>Welcome to duit</Text>
            <View style={styles.subtitle}>
              {["The one place to track everything", "for real this time"].map(
                (line) => (
                  <Text
                    key={line}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    style={[
                      styles.subtitleLine,
                      {
                        fontSize: subtitleSize,
                        lineHeight: Math.ceil(subtitleSize * 1.35),
                      },
                    ]}
                  >
                    {line}
                  </Text>
                ),
              )}
            </View>
          </View>
          {!!error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          <View style={styles.start}>
            <Pill light onPress={next} disabled={busy}>
              Get Started
            </Pill>
            <DeveloperSkip disabled={busy} />
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  const title =
    step === 4
      ? `What is your theme for ${data.year}?`
      : step === 5
        ? `What are your top 3–5 priority goals for ${data.year}?`
        : TITLES[step];
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  return (
    <GradientBackground>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.safe}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >
            <Pill
              onPress={() => update({ step: step - 1 })}
              disabled={busy}
              label="Go back"
              icon={ArrowLeft}
            />
            <DeveloperSkip disabled={busy} />
            <Text
              style={[
                styles.title,
                {
                  fontSize: headingSize,
                  lineHeight: Math.ceil(headingSize * 1.3),
                },
              ]}
            >
              {title}
            </Text>
            {step === 1 && (
              <View style={styles.nameFields}>
                <Text style={styles.label}>Enter your name</Text>
                <Field
                  label="Your name"
                  value={data.name}
                  onChangeText={(name) => update({ name })}
                />
              </View>
            )}
            {step === 2 && (
              <>
                <Text style={styles.description}>
                  So plan your month, note down all the important events and
                  non-skippable exams.
                </Text>
                <View style={styles.calendar}>
                  <View style={styles.monthHeader}>
                    <Pill
                      label="Previous month"
                      icon={ChevronLeft}
                      onPress={() => shiftMonth(-1)}
                    />
                    <Text style={styles.month}>
                      {new Date(year, month).toLocaleDateString("en-GB", {
                        month: "long",
                        year: "numeric",
                      })}
                    </Text>
                    <Pill
                      label="Next month"
                      icon={ChevronRight}
                      onPress={() => shiftMonth(1)}
                    />
                  </View>
                  <View style={styles.grid}>
                    {DAYS.map((label) => (
                      <View key={label} style={styles.cell}>
                        <Text style={styles.dayLabel}>{label}</Text>
                      </View>
                    ))}
                    {Array.from({ length: offset }, (_, index) => (
                      <View key={`empty-${index}`} style={styles.cell} />
                    ))}
                    {Array.from({ length: daysInMonth }, (_, index) => {
                      const n = index + 1;
                      const event = data.events.find(
                        (item) =>
                          item.day === n &&
                          item.month === month + 1 &&
                          item.year === year,
                      );
                      return (
                        <View key={n} style={styles.cell}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${n} ${new Date(year, month).toLocaleString("en", { month: "long" })}${event ? `, ${event.name}` : ""}`}
                            accessibilityState={{ selected: day === n }}
                            onPress={() => setDay(n)}
                            style={[
                              styles.date,
                              event && { backgroundColor: event.color },
                              day === n && styles.selectedDate,
                            ]}
                          >
                            <Text
                              style={day === n ? { color: "white" } : undefined}
                            >
                              {n}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                </View>
                <View style={styles.eventPanel}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add Event"
                    onPress={() => setAddingEvent(true)}
                    style={styles.addRow}
                  >
                    <CirclePlus size={24} color={palette.ink} />
                    <Text style={styles.addText}>Add Event</Text>
                  </Pressable>
                  {addingEvent && (
                    <View style={styles.eventForm}>
                      <Text style={styles.hint}>
                        {day
                          ? `For ${day}/${month + 1}/${year}`
                          : "Select a date on the calendar"}
                      </Text>
                      <Field
                        label="Event name"
                        placeholder="Event name"
                        value={eventName}
                        onChangeText={setEventName}
                      />
                      <View style={styles.colors}>
                        {EVENT_COLORS.map((color) => (
                          <Pressable
                            key={color}
                            accessibilityRole="button"
                            accessibilityLabel={`Event color ${color}`}
                            accessibilityState={{
                              selected: eventColor === color,
                            }}
                            onPress={() => setEventColor(color)}
                            style={[
                              styles.swatch,
                              {
                                backgroundColor: color,
                                borderWidth: color === eventColor ? 3 : 0,
                              },
                            ]}
                          />
                        ))}
                      </View>
                      <View style={styles.actions}>
                        <Pill icon={ArrowRight} onPress={addEvent}>
                          Add
                        </Pill>
                        <Pill
                          onPress={() => {
                            setAddingEvent(false);
                            setEventName("");
                            setError("");
                          }}
                        >
                          Cancel
                        </Pill>
                      </View>
                    </View>
                  )}
                  {data.events.map((event) => (
                    <View key={event.id} style={styles.eventRow}>
                      <View
                        style={[styles.dot, { backgroundColor: event.color }]}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.eventName}>{event.name}</Text>
                        <Text style={styles.hint}>
                          {event.day}/{event.month}/{event.year}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${event.name}`}
                        hitSlop={12}
                        onPress={() =>
                          update({
                            events: data.events.filter(
                              (item) => item.id !== event.id,
                            ),
                          })
                        }
                      >
                        <X size={22} color={palette.ink} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </>
            )}
            {step === 3 && (
              <View style={styles.form}>
                {data.habits.slice(0, 3).map((habit, index) => (
                  <View key={habit.id} style={styles.habit}>
                    <Field
                      label={`Habit ${index + 1}`}
                      placeholder={
                        index === 0 ? "Workout" : `Habit ${index + 1}`
                      }
                      value={habit.name}
                      onChangeText={(name) =>
                        update({
                          habits: data.habits.map((item) =>
                            item.id === habit.id ? { ...item, name } : item,
                          ),
                        })
                      }
                    />
                    <View style={styles.weekdays}>
                      {DAYS.map((label, dayIndex) => (
                        <Pressable
                          key={label}
                          accessibilityRole="checkbox"
                          accessibilityLabel={`${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][dayIndex]} for habit ${index + 1}`}
                          accessibilityState={{
                            checked: habit.days.includes(dayIndex),
                          }}
                          onPress={() =>
                            update({
                              habits: data.habits.map((item) =>
                                item.id === habit.id
                                  ? {
                                      ...item,
                                      days: item.days.includes(dayIndex)
                                        ? item.days.filter(
                                            (d) => d !== dayIndex,
                                          )
                                        : [...item.days, dayIndex].sort(),
                                    }
                                  : item,
                              ),
                            })
                          }
                          style={[
                            styles.weekday,
                            habit.days.includes(dayIndex) && {
                              backgroundColor: palette.pink,
                              borderColor: palette.pink,
                            },
                          ]}
                        >
                          <Text style={styles.weekdayText}>{label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ))}
                <Text style={styles.helper}>
                  Choose up to 3 habits and their days. Leave them blank to
                  skip. You can add more from Home later.
                </Text>
              </View>
            )}
            {step === 4 && (
              <View style={styles.form}>
                <Field
                  label={`Your theme for ${data.year}`}
                  value={data.theme}
                  onChangeText={(theme) => update({ theme })}
                />
              </View>
            )}
            {step === 5 && (
              <View style={styles.form}>
                {data.goals.map((goal, index) => (
                  <View key={index} style={styles.goal}>
                    <Text style={styles.goalNumber}>{index + 1}.</Text>
                    <View style={{ flex: 1 }}>
                      <Field
                        label={`Goal ${index + 1}`}
                        value={goal}
                        onChangeText={(value) =>
                          update({
                            goals: data.goals.map((item, i) =>
                              i === index ? value : item,
                            ),
                          })
                        }
                      />
                    </View>
                  </View>
                ))}
                <Text style={styles.helper}>
                  One, two, or five—start with what matters to you.
                </Text>
              </View>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}
            <View style={styles.next}>
              <Pill icon={ArrowRight} onPress={next} disabled={busy}>
                {busy ? "Saving…" : step === 5 ? "All set" : "Next"}
              </Pill>
            </View>
            {step >= 2 && (
              <Text style={styles.optional}>
                Optional · leave blank to skip
              </Text>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </GradientBackground>
  );
}
const styles = StyleSheet.create({
  developerSkip: {
    minHeight: 44,
    justifyContent: "center",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  developerSkipText: {
    color: "#080808",
    fontFamily: "DMSans_400Regular",
    fontSize: 13,
    textDecorationLine: "underline",
  },
  safe: { flex: 1 },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  content: { padding: 24, paddingBottom: 44, flexGrow: 1 },
  pill: {
    backgroundColor: palette.ink,
    borderRadius: 30,
    paddingHorizontal: 14,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 6,
  },
  iconPill: { width: 44, paddingHorizontal: 0, borderRadius: 22 },
  pillText: { color: "white", fontFamily: "DMSans_400Regular", fontSize: 16 },
  lightPill: {
    backgroundColor: "white",
    width: "100%",
    minHeight: 50,
    alignSelf: "center",
  },
  title: {
    fontFamily: "DMSans_500Medium",
    color: "white",
    fontSize: 29,
    lineHeight: 38,
    marginTop: 22,
    marginBottom: 24,
  },
  nameFields: { marginTop: 45 },
  label: {
    color: "white",
    fontSize: 20,
    fontFamily: "DMSans_400Regular",
    marginBottom: 12,
  },
  input: {
    backgroundColor: "white",
    borderRadius: 26,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 42,
    width: "100%",
    maxWidth: 250,
    fontSize: 17,
    color: palette.ink,
    fontFamily: "DMSans_400Regular",
  },
  description: {
    fontFamily: "DMSans_400Regular",
    color: "white",
    fontSize: 19,
    lineHeight: 25,
    marginBottom: 24,
  },
  form: { marginTop: 22, maxWidth: 420, width: "100%" },
  habit: { marginBottom: 18 },
  weekdays: {
    flexDirection: "row",
    gap: 4,
    marginTop: 6,
    justifyContent: "space-between",
    maxWidth: 290,
  },
  weekday: {
    borderWidth: 1.5,
    borderColor: "#FFFFFFB3",
    minHeight: 44,
    flex: 1,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  weekdayText: { color: "white", fontFamily: "DMSans_500Medium", fontSize: 14 },
  helper: {
    color: "white",
    fontFamily: "DMSans_400Regular",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
  },
  goal: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
    gap: 14,
  },
  goalNumber: {
    color: "white",
    fontFamily: "DMSans_400Regular",
    fontSize: 29,
    width: 26,
  },
  next: { flexDirection: "row", justifyContent: "flex-end", marginTop: 28 },
  optional: {
    color: "white",
    textAlign: "right",
    marginTop: 12,
    fontFamily: "DMSans_400Regular",
    fontSize: 12,
  },
  error: {
    color: "#171717",
    backgroundColor: "#FFF1FA",
    padding: 14,
    borderRadius: 15,
    marginVertical: 12,
    fontFamily: "DMSans_400Regular",
  },
  welcome: { flex: 1, paddingHorizontal: 20 },
  welcomeContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 20,
  },
  welcomeTitle: {
    fontFamily: "DMSans_500Medium",
    fontSize: 36,
    color: "black",
    marginTop: 32,
    textAlign: "center",
  },
  subtitle: {
    width: "100%",
    alignItems: "center",
    marginTop: 25,
  },
  subtitleLine: {
    fontFamily: "DMSans_400Regular",
    color: "black",
    textAlign: "center",
    width: "100%",
  },
  start: {
    width: "70%",
    maxWidth: 320,
    alignSelf: "center",
    paddingBottom: 80,
    paddingTop: 24,
  },
  success: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 60,
  },
  successAction: { position: "absolute", bottom: 100, alignSelf: "center" },
  successText: {
    fontFamily: "DMSans_400Regular",
    fontSize: 44,
    lineHeight: 54,
    textAlign: "center",
  },
  calendar: { backgroundColor: "#FAFAF7", borderRadius: 26, padding: 12 },
  monthHeader: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  month: { fontFamily: "DMSans_400Regular", fontSize: 18, color: "#3820DC" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: {
    width: `${100 / 7}%`,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  dayLabel: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  date: {
    width: 33,
    height: 33,
    backgroundColor: "#D9D9D9",
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedDate: {
    backgroundColor: palette.ink,
    borderWidth: 2,
    borderColor: palette.pink,
  },
  eventPanel: {
    backgroundColor: "#F0F0D9",
    borderRadius: 24,
    padding: 20,
    marginTop: 24,
    minHeight: 135,
  },
  addRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  addText: { fontSize: 20, fontFamily: "DMSans_400Regular" },
  eventForm: { marginTop: 10, gap: 12 },
  hint: { fontSize: 13, color: "#545454", fontFamily: "DMSans_400Regular" },
  colors: { flexDirection: "row", gap: 9 },
  swatch: { width: 44, height: 44, borderRadius: 24, borderColor: "black" },
  actions: { flexDirection: "row", gap: 12 },
  eventRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 15,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  eventName: { fontFamily: "DMSans_500Medium", fontSize: 16 },
});
