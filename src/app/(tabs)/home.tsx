import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Plus from "lucide-react-native/icons/plus";
import Circle from "lucide-react-native/icons/circle";
import Check from "lucide-react-native/icons/check";
import Svg, { Circle as SvgCircle } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import { getName } from "../../storage/onboarding";
import { toggleTask, toggleSubTask } from "../../storage/tasks";
import {
  DailyHabits,
  getHabits,
  getWeekHabits,
  saveHabitProgress,
  saveHabits,
  getLongestHabitStreak,
} from "../../storage/habits";
import { Habit } from "../../storage/setup";
import { Task } from "../../types";
import { dateKey, weekOf } from "../../utils/date";
import {
  GradientBackground,
  palette,
} from "../../components/GradientBackground";
import { TaskSheet } from "../../components/TaskSheet";
import { HabitRow } from "../../components/HabitRow";
import { DeletePrompt } from "../../components/DeletePrompt";
import { TaskText } from "../../components/TaskText";
import { LifeReviewPrompt } from "../../components/LifeReviewPrompt";
import { StreakIcon } from "../../components/StreakIcon";
import {
  getDailyTasks as getTasks,
  saveDailyTasks as saveTasks,
} from "../../storage/taskLedger";
import { dailyQuote } from "../../utils/quote";
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
function CompletionRing({ tasks }: { tasks: Task[] }) {
  const completed = tasks.filter((task) => task.done).length;
  const progress = tasks.length ? completed / tasks.length : 0;
  const circumference = 2 * Math.PI * 44;
  return (
    <View
      accessible
      accessibilityLabel={`${Math.round(progress * 100)} percent complete, ${completed} of ${tasks.length} tasks`}
      style={styles.ring}
    >
      <Svg width={100} height={100} viewBox="0 0 100 100">
        <SvgCircle
          cx={50}
          cy={50}
          r={44}
          fill="black"
          stroke="white"
          strokeWidth={8}
        />
        <SvgCircle
          cx={50}
          cy={50}
          r={44}
          fill="none"
          stroke={palette.pink}
          strokeWidth={8}
          strokeDasharray={`${circumference * progress} ${circumference}`}
          transform="rotate(-90 50 50)"
        />
      </Svg>
      <Text style={styles.ringNumber}>{Math.round(progress * 100)}%</Text>
    </View>
  );
}
export default function HomeScreen() {
  const [today, setToday] = useState(() => new Date());
  const day = dateKey(today);
  const dates = weekOf(today);
  const [name, setName] = useState("there");
  const [longestStreak, setLongestStreak] = useState<number | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [week, setWeek] = useState<Record<string, DailyHabits>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<{
    task: Task | null;
    day: string;
  } | null>(null);
  const [deletion, setDeletion] = useState<{
    name: string;
    run: () => Promise<void>;
  } | null>(null);
  const locked = useRef(false);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const [savedName, savedTasks, savedHabits, savedStreak] =
        await Promise.all([
          getName(),
          getTasks(day),
          getHabits(),
          getLongestHabitStreak(),
        ]);
      const savedWeek = await getWeekHabits(weekOf(today), savedHabits);
      if (request !== generation.current) return;
      setName(savedName);
      setLongestStreak(savedStreak);
      setTasks(savedTasks);
      setHabits(savedHabits);
      setWeek(savedWeek);
    } catch {
      if (request === generation.current)
        setError("Could not load your day. Tap Retry before making changes.");
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [day]);
  useFocusEffect(
    useCallback(() => {
      setToday(new Date());
      void load();
      return () => {
        generation.current++;
      };
    }, [load]),
  );
  useEffect(() => {
    const refresh = () =>
      setToday((current) =>
        dateKey(current) === dateKey(new Date()) ? current : new Date(),
      );
    const timer = setInterval(refresh, 30000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  const mutate = async (write: () => Promise<void>) => {
    if (locked.current) throw Error("Busy");
    locked.current = true;
    setBusy(true);
    try {
      await write();
      setError("");
    } catch (error) {
      setError("Your change could not be saved. Please retry.");
      throw error;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const storeTasks = async (updated: Task[]) =>
    mutate(async () => {
      await saveTasks(updated, day);
      setTasks(updated);
    });
  const run = (write: () => Promise<void>) => {
    void write().catch(() => {});
  };
  const active = week[day]?.scheduled ?? [];
  const done = week[day]?.done ?? [];
  const completeDay = (index: number) => {
    const entry = week[dateKey(dates[index])];
    return (
      !!entry?.scheduled.length &&
      entry.scheduled.every((habit) => entry.done.includes(habit.id))
    );
  };
  // Compare dates numerically; storage keys intentionally retain the original format.
  const isComplete = (index: number) =>
    index >= 0 &&
    index < 7 &&
    dates[index].getTime() <=
      new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
      ).getTime() &&
    completeDay(index);
  const streaks: { start: number; length: number }[] = [];
  dates.forEach((_, index) => {
    if (!isComplete(index)) return;
    const previous = streaks[streaks.length - 1];
    if (previous && previous.start + previous.length === index)
      previous.length++;
    else streaks.push({ start: index, length: 1 });
  });
  const toggleHabit = (habit: Habit) =>
    run(() =>
      mutate(async () => {
        const updated = done.includes(habit.id)
          ? done.filter((id) => id !== habit.id)
          : [...done, habit.id];
        await saveHabitProgress(day, updated, active);
        setWeek((current) => ({
          ...current,
          [day]: { scheduled: active, done: updated },
        }));
        // Keep the same lifetime streak shown on Profile in sync after a swipe.
        await getLongestHabitStreak()
          .then(setLongestStreak)
          .catch(() => {});
      }),
    );
  const deleteTask = (task: Task) =>
    setDeletion({
      name: `“${task.label}”`,
      run: () => storeTasks(tasks.filter((item) => item.id !== task.id)),
    });
  return (
    <GradientBackground home>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.greeting}>Hi {name}</Text>
            <View style={styles.headerActions}>
              {longestStreak !== null && (
                <View
                  accessible
                  accessibilityLabel={`Longest habit streak: ${longestStreak} days`}
                  style={styles.streakBadge}
                >
                  <Text style={styles.streakCount}>{longestStreak}</Text>
                  <StreakIcon size={26} />
                </View>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add a task or habit"
                disabled={loading || busy || !!error}
                onPress={() => setEditor({ task: null, day })}
                style={styles.plus}
              >
                <Plus size={23} color="black" strokeWidth={2.5} />
              </Pressable>
            </View>
          </View>
          <Text style={styles.quote}>{dailyQuote(today)}</Text>
          <View style={styles.week}>
            {streaks.map((streak) => (
              <LinearGradient
                key={streak.start}
                colors={["#FD85DF", "#D7ADDC"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  position: "absolute",
                  top: 54,
                  height: 28,
                  borderRadius: 20,
                  left: `${(streak.start / 7) * 100}%`,
                  width: `${(streak.length / 7) * 100}%`,
                }}
              />
            ))}
            {dates.map((date, index) => (
              <View key={dateKey(date)} style={styles.weekColumn}>
                <View
                  style={[
                    styles.weekday,
                    dateKey(date) === day && styles.today,
                  ]}
                >
                  <Text style={styles.weekText}>{DAYS[index]}</Text>
                </View>
                <View style={styles.dateCell}>
                  <Text style={styles.dateText}>{date.getDate()}</Text>
                </View>
              </View>
            ))}
          </View>
          {loading ? (
            <ActivityIndicator color="white" style={{ margin: 24 }} />
          ) : (
            <>
              {!!error && (
                <View style={styles.error}>
                  <Text accessibilityRole="alert">{error}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void load()}
                    style={{ paddingVertical: 12 }}
                  >
                    <Text>Retry</Text>
                  </Pressable>
                </View>
              )}
              <View style={styles.habits}>
                {active.map((habit) => (
                  <HabitRow
                    key={habit.id}
                    name={habit.name}
                    done={done.includes(habit.id)}
                    disabled={busy || !!error}
                    onToggle={() => toggleHabit(habit)}
                    onDelete={() =>
                      setDeletion({
                        name: `habit “${habit.name}”`,
                        run: () =>
                          mutate(async () => {
                            const updated = habits.filter(
                              (item) => item.id !== habit.id,
                            );
                            await saveHabits(updated);
                            setHabits(updated);
                            setWeek(await getWeekHabits(dates, updated));
                          }),
                      })
                    }
                  />
                ))}
              </View>
              <Text style={styles.heading}>Tasks for the Day</Text>
              <View style={styles.tasksArea}>
                <View style={styles.taskList}>
                  {!tasks.length && (
                    <Text style={styles.empty}>No tasks added yet :/</Text>
                  )}
                  {tasks.map((task) => (
                    <View key={task.id} style={styles.taskBlock}>
                      <View style={styles.taskRow}>
                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityLabel={`Complete ${task.label}`}
                          accessibilityState={{ checked: task.done }}
                          disabled={busy || !!error}
                          onPress={() =>
                            run(() =>
                              storeTasks(
                                tasks.map((item) =>
                                  item.id === task.id ? toggleTask(item) : item,
                                ),
                              ),
                            )
                          }
                          onLongPress={() => deleteTask(task)}
                          style={styles.check}
                        >
                          {task.done ? (
                            <Check
                              size={21}
                              color="#080808"
                              strokeWidth={3.5}
                            />
                          ) : (
                            <Circle size={16} color="black" />
                          )}
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${task.label}`}
                          disabled={busy || !!error}
                          onPress={() => setEditor({ task, day })}
                          onLongPress={() => deleteTask(task)}
                          style={styles.taskLabel}
                        >
                          <TaskText text={task.label} done={task.done} />
                          {!!task.tag && (
                            <View
                              style={[
                                styles.tag,
                                { backgroundColor: task.color ?? "#FF8A22" },
                              ]}
                            >
                              <Text style={styles.tagText}>{task.tag}</Text>
                            </View>
                          )}
                        </Pressable>
                      </View>
                      {task.subTasks.map((sub) => (
                        <Pressable
                          key={sub.id}
                          accessibilityRole="checkbox"
                          accessibilityLabel={`Complete subtask ${sub.label}`}
                          accessibilityState={{ checked: sub.done }}
                          disabled={busy || !!error}
                          onPress={() =>
                            run(() =>
                              storeTasks(
                                tasks.map((item) =>
                                  item.id === task.id
                                    ? toggleSubTask(item, sub.id)
                                    : item,
                                ),
                              ),
                            )
                          }
                          onLongPress={() =>
                            setDeletion({
                              name: `subtask “${sub.label}”`,
                              run: () =>
                                storeTasks(
                                  tasks.map((item) =>
                                    item.id === task.id
                                      ? {
                                          ...item,
                                          subTasks: item.subTasks.filter(
                                            (child) => child.id !== sub.id,
                                          ),
                                        }
                                      : item,
                                  ),
                                ),
                            })
                          }
                          style={styles.subRow}
                        >
                          {sub.done ? (
                            <Check
                              size={16}
                              color="#080808"
                              strokeWidth={3.5}
                            />
                          ) : (
                            <Circle size={11} color="black" />
                          )}
                          <TaskText text={sub.label} done={sub.done} small />
                        </Pressable>
                      ))}
                    </View>
                  ))}
                </View>
                <CompletionRing tasks={tasks} />
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
      {editor && (
        <TaskSheet
          key={editor.task?.id ?? "new"}
          task={editor.task}
          day={editor.day}
          onClose={() => setEditor(null)}
          onSaveHabit={async (habit) => {
            await mutate(async () => {
              const saved = await getHabits();
              const updated = [
                ...saved.filter((item) => item.id !== habit.id),
                habit,
              ];
              const updatedWeek = await getWeekHabits(dates, updated);
              await saveHabits(updated);
              setHabits(updated);
              setWeek(updatedWeek);
            });
          }}
          onSave={async (task) => {
            await mutate(async () => {
              const saved = await getTasks(editor.day);
              const updated = editor.task
                ? saved.map((item) => (item.id === task.id ? task : item))
                : [...saved, task];
              await saveTasks(updated, editor.day, task);
              if (editor.day === day) setTasks(updated);
            });
          }}
          onDelete={async () => {
            await mutate(async () => {
              const saved = await getTasks(editor.day);
              const updated = saved.filter(
                (item) => item.id !== editor.task?.id,
              );
              await saveTasks(updated, editor.day);
              if (editor.day === day) setTasks(updated);
            });
          }}
        />
      )}
      <DeletePrompt
        name={deletion?.name ?? null}
        onCancel={() => setDeletion(null)}
        onDelete={() => {
          if (deletion && !busy)
            run(async () => {
              await deletion.run();
              setDeletion(null);
            });
        }}
      />
      <LifeReviewPrompt />
    </GradientBackground>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 28, paddingTop: 24, paddingBottom: 130 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  streakBadge: { flexDirection: "row", alignItems: "center", gap: 2 },
  streakCount: { fontFamily: "DMSans_700Bold", fontSize: 19, color: "#080808" },
  greeting: {
    fontFamily: "DMSans_400Regular",
    fontSize: 38,
    color: "white",
    flex: 1,
  },
  plus: {
    width: 30,
    height: 30,
    borderRadius: 20,
    backgroundColor: palette.pink,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  quote: {
    fontFamily: "DMSans_700Bold",
    fontStyle: "italic",
    fontSize: 16,
    color: "black",
    marginTop: 4,
  },
  week: { flexDirection: "row", marginTop: 18, marginBottom: 26 },
  weekColumn: { flex: 1, alignItems: "center" },
  weekday: {
    height: 40,
    width: 40,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 24,
  },
  today: { backgroundColor: "#FF00A8" },
  weekText: { fontFamily: "DMSans_500Medium", fontSize: 20, color: "white" },
  dateCell: {
    width: "100%",
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  dateText: { fontFamily: "DMSans_500Medium", fontSize: 20, color: "white" },
  habits: { marginBottom: 20 },
  heading: {
    fontFamily: "DMSans_500Medium",
    fontSize: 28,
    color: "black",
    marginBottom: 18,
  },
  tasksArea: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  taskList: { flex: 1, minWidth: 0 },
  empty: { fontFamily: "DMSans_500Medium", fontSize: 18, marginTop: 4 },
  ring: {
    width: 100,
    height: 100,
    marginTop: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  ringNumber: {
    position: "absolute",
    color: "white",
    fontSize: 20,
    fontFamily: "DMSans_400Regular",
  },
  taskBlock: { marginBottom: 7 },
  taskRow: { flexDirection: "row", alignItems: "center" },
  check: { minHeight: 36, minWidth: 27, justifyContent: "center" },
  taskLabel: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
    paddingVertical: 6,
  },
  tag: { paddingHorizontal: 4, paddingVertical: 1, borderRadius: 2 },
  tagText: { fontFamily: "DMSans_500Medium", fontSize: 10, color: "white" },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: 30,
    minHeight: 30,
  },
  error: {
    padding: 14,
    backgroundColor: "#FFF0FA",
    borderRadius: 14,
    marginBottom: 12,
  },
});
