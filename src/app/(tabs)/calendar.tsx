import { randomUUID } from "../../utils/id";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Plus from "lucide-react-native/icons/plus";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import {
  GradientBackground,
  palette,
} from "../../components/GradientBackground";
import { BackupControl } from "../../cloud/BackupControl";
import { useCloud } from "../../cloud/CloudProvider";
import {
  dayDate,
  dayString,
  JOURNAL_BLUE,
  MIN_DAY,
  monthDays,
} from "../../journal/dates";
import {
  importOnboardingEvents,
  monthRecords,
  saveEvent,
  subscribeJournal,
} from "../../journal/repository";
import { Journal, JournalEvent } from "../../journal/types";
import { JournalPhoto } from "../../journal/Photos";
import { EventSheet } from "../../journal/EventSheet";
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export default function CalendarScreen() {
  const cloud = useCloud();
  const [today, setToday] = useState(dayString);
  useEffect(() => {
    const refresh = () => setToday(dayString());
    const timer = setInterval(refresh, 30000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  const [month, setMonth] = useState(() => dayString().slice(0, 7)),
    [selected, setSelected] = useState(() => dayString()),
    [logs, setLogs] = useState<Journal[]>([]),
    [events, setEvents] = useState<JournalEvent[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [editor, setEditor] = useState<{
      event: JournalEvent | null;
      day: string;
    } | null>(null),
    [attempt, setAttempt] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      if (!cloud.ready) return;
      const load = async () => {
        try {
          await importOnboardingEvents(cloud.scope);
          const { logs: savedLogs, events: savedEvents } = await monthRecords(
            cloud.scope,
            month,
          );
          if (active) {
            setLogs(savedLogs);
            setEvents(savedEvents);
            setError("");
          }
        } catch {
          if (active)
            setError(
              "Could not load your calendar. Retry to keep your records safe.",
            );
        } finally {
          if (active) setLoading(false);
        }
      };
      void load();
      const unsubscribe = subscribeJournal(() => {
        void load();
      });
      return () => {
        active = false;
        unsubscribe();
      };
    }, [cloud.scope, cloud.ready, month, attempt]),
  );
  const shift = (direction: number) => {
    const date = dayDate(`${month}-01`);
    date.setMonth(date.getMonth() + direction);
    const next = dayString(date).slice(0, 7);
    if (next < MIN_DAY.slice(0, 7)) return;
    setMonth(next);
    setSelected(next === dayString().slice(0, 7) ? dayString() : `${next}-01`);
  };
  const cells = monthDays(month);
  while (cells.length % 7) cells.push(null);
  const selectedEvents = events.filter((event) => event.day === selected);
  const logMap = new Map(logs.map((log) => [log.day, log]));
  const selectedLog = logMap.get(selected);
  const hasLog =
    !!selectedLog &&
    (!!selectedLog.text.trim() || selectedLog.photos.length > 0);
  return (
    <GradientBackground home>
      <SafeAreaView style={styles.root} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topBar}>
            <Text style={styles.label}>Kalendar</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add calendar event"
              disabled={loading || !!error || !cloud.ready}
              onPress={() => setEditor({ event: null, day: selected })}
              style={styles.plus}
            >
              <Plus size={28} color="black" strokeWidth={2.5} />
            </Pressable>
          </View>
          <Text style={styles.year}>{month.slice(0, 4)}</Text>
          <View style={styles.monthHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              disabled={month <= MIN_DAY.slice(0, 7)}
              onPress={() => shift(-1)}
              style={[
                styles.arrow,
                { opacity: month <= MIN_DAY.slice(0, 7) ? 0.3 : 1 },
              ]}
            >
              <ChevronLeft size={15} color="white" />
            </Pressable>
            <View style={styles.monthTitle}>
              <Text style={styles.month}>
                {dayDate(`${month}-01`).toLocaleString("en-GB", {
                  month: "long",
                })}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => shift(1)}
              style={styles.arrow}
            >
              <ChevronRight size={15} color="white" />
            </Pressable>
          </View>
          <BackupControl />
          <View style={styles.grid}>
            {DAYS.map((day) => (
              <View key={day} style={styles.weekCell}>
                <Text style={styles.weekday}>{day}</Text>
              </View>
            ))}
            {cells.map((day, index) => {
              if (!day)
                return (
                  <View key={`empty-${index}`} style={styles.cell}>
                    <View style={styles.emptyDate} />
                  </View>
                );
              const photo = logMap.get(day)?.photos[0],
                dayEvents = events.filter((event) => event.day === day),
                isSelected = day === selected,
                isToday = day === today;
              return (
                <View key={day} style={styles.cell}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${day}${isToday ? ", today" : ""}${photo ? ", has photos" : ""}${dayEvents.length ? `, ${dayEvents.length} events` : ""}`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setSelected(day)}
                    style={[
                      styles.date,
                      {
                        backgroundColor: dayEvents[0]?.color ?? "#D9D9D9",
                        borderColor: isToday
                          ? palette.pink
                          : isSelected
                            ? JOURNAL_BLUE
                            : "transparent",
                        borderWidth: isToday ? 3 : isSelected ? 2 : 0,
                      },
                    ]}
                  >
                    {photo && (
                      <JournalPhoto
                        photo={photo}
                        scope={cloud.scope}
                        thumbnail
                      />
                    )}
                    {!photo && (
                      <Text
                        style={[
                          styles.dayNumber,
                          dayEvents.length > 0 && { color: "white" },
                        ]}
                      >
                        {dayDate(day).getDate()}
                      </Text>
                    )}
                  </Pressable>
                  {dayEvents.length > 1 && (
                    <View style={styles.eventDots}>
                      {dayEvents.slice(0, 4).map((event) => (
                        <View
                          key={event.id}
                          style={[styles.dot, { backgroundColor: event.color }]}
                        />
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
          {!cloud.ready || loading ? (
            <ActivityIndicator color={JOURNAL_BLUE} style={{ margin: 24 }} />
          ) : error ? (
            <View style={styles.error}>
              <Text accessibilityRole="alert">{error}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAttempt((value) => value + 1)}
                style={{ padding: 12 }}
              >
                <Text>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.section}>
                <Text style={styles.heading}>Events</Text>
                {selectedEvents.length ? (
                  selectedEvents.map((event) => (
                    <Pressable
                      key={event.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit event ${event.name}`}
                      onPress={() => setEditor({ event, day: selected })}
                      style={[styles.event, { backgroundColor: event.color }]}
                    >
                      <Text
                        style={[
                          styles.eventText,
                          {
                            color:
                              event.color === JOURNAL_BLUE ? "white" : "black",
                          },
                        ]}
                      >
                        {event.name}
                      </Text>
                    </Pressable>
                  ))
                ) : (
                  <Text style={styles.empty}>No events scheduled</Text>
                )}
              </View>
              <View style={styles.section}>
                <Text style={styles.heading}>Logs</Text>
                {hasLog ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Read log for ${selected}`}
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/log",
                        params: { day: selected, request: randomUUID() },
                      })
                    }
                    style={styles.read}
                  >
                    <Text style={styles.readText}>Read</Text>
                    <ArrowRight size={22} color="black" />
                  </Pressable>
                ) : (
                  <Text style={styles.empty}>Nothing logged</Text>
                )}
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
      {editor && (
        <EventSheet
          key={editor.event?.id ?? editor.day}
          event={editor.event}
          day={editor.day}
          onClose={() => setEditor(null)}
          onSave={(event) => saveEvent(cloud.scope, event)}
        />
      )}
    </GradientBackground>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingTop: 12, paddingHorizontal: 22, paddingBottom: 135 },
  topBar: { minHeight: 52, justifyContent: "center", marginBottom: 2 },
  label: {
    fontFamily: "DMSans_400Regular",
    fontSize: 14,
    color: "white",
    textAlign: "center",
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
  },
  monthTitle: { alignItems: "center" },
  month: { fontFamily: "DMSans_500Medium", fontSize: 36, color: palette.pink },
  year: {
    fontFamily: "DMSans_400Regular",
    fontSize: 12,
    color: "white",
    textAlign: "center",
    marginBottom: 2,
  },
  arrow: {
    backgroundColor: "black",
    borderRadius: 20,
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    padding: 2,
  },
  plus: {
    position: "absolute",
    right: -6,
    top: 0,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 20 },
  weekCell: {
    width: `${100 / 7}%`,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  weekday: { fontFamily: "DMSans_400Regular", fontSize: 17 },
  cell: {
    width: `${100 / 7}%`,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
  },
  date: {
    width: 36,
    height: 36,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  emptyDate: {
    width: 34,
    height: 34,
    borderRadius: 20,
    backgroundColor: "#D9D9D9",
  },
  dayNumber: { fontFamily: "DMSans_400Regular", fontSize: 16 },
  eventDots: { flexDirection: "row", gap: 2, position: "absolute", bottom: 0 },
  dot: { width: 4, height: 4, borderRadius: 3 },
  section: { marginTop: 36, paddingHorizontal: 12 },
  heading: {
    fontFamily: "DMSans_500Medium",
    fontSize: 22,
    color: JOURNAL_BLUE,
    marginBottom: 12,
  },
  event: {
    paddingVertical: 4,
    paddingHorizontal: 14,
    borderRadius: 22,
    marginBottom: 10,
    minHeight: 32,
    justifyContent: "center",
  },
  eventText: { fontFamily: "DMSans_500Medium", fontSize: 16 },
  empty: { fontFamily: "DMSans_500Medium", fontSize: 14, paddingLeft: 4 },
  read: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    minHeight: 32,
    backgroundColor: palette.pink,
    borderRadius: 22,
  },
  readText: { fontFamily: "DMSans_400Regular", fontSize: 18 },
  error: {
    backgroundColor: "#FFF3FC",
    padding: 16,
    borderRadius: 18,
    marginTop: 24,
  },
});
