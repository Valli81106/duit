import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  PanResponder,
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
import Images from "lucide-react-native/icons/images";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "../../utils/id";
import { useCloud } from "../../cloud/CloudProvider";
import { BackupControl } from "../../cloud/BackupControl";
import {
  clampDay,
  dateLabel,
  dayString,
  MIN_DAY,
  moveDay,
  normalizeDay,
  JOURNAL_BLUE,
} from "../../journal/dates";
import { useJournal } from "../../journal/useJournal";
import { PhotoStack } from "../../journal/Photos";
import { PhotoGallery } from "../../journal/PhotoGallery";
import { storePhoto } from "../../journal/media";
import { Photo } from "../../journal/types";
export default function LogScreen() {
  const cloud = useCloud();
  const params = useLocalSearchParams<{ day?: string; request?: string }>();
  const [day, setDay] = useState(() => dayString()),
    [galleryIndex, setGalleryIndex] = useState<number | null>(null),
    [adding, setAdding] = useState(false),
    [error, setError] = useState("");
  const editing = day === dayString();
  const journal = useJournal(cloud.scope, day, cloud.ready);
  const current = useRef({ day, controller: journal.controller, adding });
  current.current = { day, controller: journal.controller, adding };
  const consumedRequest = useRef<string | null>(null);
  const lastToday = useRef(dayString());
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const openDay = useCallback(async (next: string) => {
    if (current.current.adding) return;
    try {
      await current.current.controller?.flush();
      Keyboard.dismiss();
      const target = clampDay(next);
      setDay(target);
      setGalleryIndex(null);
      setError("");
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch {
      setError("Your changes are not saved yet. Retry before switching days.");
    }
  }, []);
  const navigate = useRef(openDay);
  navigate.current = openDay;
  useFocusEffect(
    useCallback(() => {
      let target = dayString();
      try {
        const signature = `${params.day ?? ""}:${params.request ?? ""}`;
        if (params.day && consumedRequest.current !== signature) {
          target = clampDay(normalizeDay(params.day));
          consumedRequest.current = signature;
        }
      } catch {
        setError("That date is invalid. Opening today.");
      }
      void openDay(target);
      return () => {
        void current.current.controller?.flush().catch(() => {});
      };
    }, [params.day, params.request, openDay]),
  );
  useEffect(() => {
    const refresh = () => {
      const today = dayString();
      if (today !== lastToday.current) {
        if (current.current.day === lastToday.current)
          void navigate.current(today);
        lastToday.current = today;
      }
    };
    const timer = setInterval(refresh, 15000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 15 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onPanResponderRelease: (_, gesture) => {
        if (Math.abs(gesture.dx) > 45)
          void navigate.current(
            moveDay(current.current.day, gesture.dx > 0 ? -1 : 1),
          );
      },
    }),
  ).current;
  const addPhotos = async () => {
    if (adding || !journal.controller || day !== dayString()) return;
    setAdding(true);
    setError("");
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(
          "Photo access is needed to add images. You can allow it in your phone settings.",
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        quality: 1,
      });
      if (result.canceled) return;
      const controller = journal.controller;
      for (const asset of result.assets) {
        if (day !== dayString())
          throw Error("This day has ended. Past logs are view-only.");
        if (asset.fileSize && asset.fileSize > 25 * 1024 * 1024)
          throw Error(
            "That photo is larger than 25 MB. Other imported photos are already saved.",
          );
        const id = randomUUID(),
          mimeType = asset.mimeType ?? "image/jpeg";
        const ext = (
          {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
            "image/heic": "heic",
            "image/heif": "heif",
            "image/gif": "gif",
            "image/avif": "avif",
          } as Record<string, string>
        )[mimeType];
        if (!ext)
          throw Error(
            "This image format is not supported. Choose a JPEG, PNG, HEIC, GIF, AVIF, or WebP.",
          );
        const photo: Photo = { id, fileName: `${id}.${ext}`, mimeType };
        await storePhoto(asset.uri, photo);
        if (day !== dayString())
          throw Error("This day has ended. Past logs are view-only.");
        controller.change({
          photos: [...controller.getSnapshot().entry.photos, photo],
        });
        await controller.flush();
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not add photos. Please retry.",
      );
    } finally {
      setAdding(false);
    }
  };
  const deletePhoto = async (photo: Photo) => {
    if (day !== dayString()) throw Error("Past logs are view-only.");
    const controller = journal.controller;
    if (!controller) throw Error("Log is still loading.");
    controller.change({
      photos: controller
        .getSnapshot()
        .entry.photos.filter((item) => item.id !== photo.id),
    });
    await controller.flush();
  };
  const entry = journal.entry;
  return (
    <LinearGradient
      colors={["#FFFEFF", "#FFB3EE", "#FD85DF"]}
      locations={[0, 0.3, 0.58]}
      style={styles.root}
    >
      <SafeAreaView style={styles.root} edges={["top"]}>
        <KeyboardAvoidingView
          style={styles.root}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.header}>
            <View {...pan.panHandlers} style={styles.dateNavigation}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous day"
                disabled={day <= MIN_DAY || adding}
                onPress={() => void openDay(moveDay(day, -1))}
                style={styles.arrow}
              >
                <ChevronLeft size={18} color={JOURNAL_BLUE} />
              </Pressable>
              <View style={styles.datePill}>
                <Text style={styles.dateLabel}>{dateLabel(day)}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next day"
                disabled={day >= dayString() || adding}
                onPress={() => void openDay(moveDay(day, 1))}
                style={styles.arrow}
              >
                <ChevronRight size={18} color={JOURNAL_BLUE} />
              </Pressable>
            </View>
            <BackupControl />
            <Text style={styles.saveStatus}>
              {journal.dirty || journal.saving
                ? "Saving on device…"
                : entry?.revision
                  ? entry.synced
                    ? "Saved on device · Backed up"
                    : cloud.email
                      ? "Saved on device · Backup pending"
                      : "Saved on device"
                  : ""}
            </Text>
          </View>
          {editing && (
            <View style={styles.fab}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add photos to this log"
                disabled={adding || journal.loading || !!journal.loadError}
                onPress={() => void addPhotos()}
                style={styles.fabButton}
              >
                {adding ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Images size={22} color="black" />
                )}
              </Pressable>
            </View>
          )}
          {!cloud.ready || journal.loading ? (
            <View style={styles.loading}>
              {cloud.error ? (
                <>
                  <Text style={styles.error}>{cloud.error}</Text>
                  <Pressable accessibilityRole="button" onPress={cloud.retry}>
                    <Text>Retry</Text>
                  </Pressable>
                </>
              ) : (
                <ActivityIndicator color={JOURNAL_BLUE} />
              )}
            </View>
          ) : journal.loadError ? (
            <View style={styles.errorBox}>
              <Text>{journal.loadError}</Text>
              <Pressable accessibilityRole="button" onPress={journal.retry}>
                <Text>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              ref={scroll}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
              showsVerticalScrollIndicator={false}
            >
              {entry && entry.photos.length > 0 && (
                <PhotoStack
                  photos={entry.photos}
                  scope={cloud.scope}
                  onOpen={setGalleryIndex}
                />
              )}
              {editing ? (
                <TextInput
                  accessibilityLabel={`Journal for ${day}`}
                  multiline
                  editable={!adding}
                  value={entry?.text ?? ""}
                  onChangeText={(text) => {
                    if (day === dayString())
                      journal.controller?.change({ text });
                  }}
                  onBlur={() =>
                    void journal.controller?.flush().catch(() => {})
                  }
                  placeholder="Start your log"
                  placeholderTextColor="#929292"
                  selectionColor={JOURNAL_BLUE}
                  style={styles.writing}
                />
              ) : (
                <Text selectable style={styles.readOnly}>
                  {entry?.text || "Nothing logged"}
                </Text>
              )}
              {!!(error || journal.error) && (
                <View style={styles.errorBox}>
                  <Text accessibilityRole="alert" style={styles.error}>
                    {error || journal.error}
                  </Text>
                  {journal.dirty && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        void journal.controller?.flush().catch(() => {})
                      }
                      style={styles.retry}
                    >
                      <Text>Retry saving</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </ScrollView>
          )}
          {galleryIndex !== null && entry && (
            <PhotoGallery
              photos={entry.photos}
              scope={cloud.scope}
              initialIndex={galleryIndex}
              onClose={() => setGalleryIndex(null)}
              onDelete={editing ? deletePhoto : undefined}
            />
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingTop: 24, alignItems: "center" },
  dateNavigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  datePill: {
    backgroundColor: JOURNAL_BLUE,
    borderRadius: 30,
    paddingHorizontal: 27,
    paddingVertical: 8,
    minWidth: 137,
    alignItems: "center",
  },
  dateLabel: { fontFamily: "DMSans_500Medium", fontSize: 20, color: "white" },
  arrow: {
    width: 40,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  saveStatus: {
    fontFamily: "DMSans_400Regular",
    fontSize: 10,
    color: "#5A5190",
    height: 17,
  },
  fab: { position: "absolute", right: 0, top: 76, zIndex: 10 },
  fabButton: {
    backgroundColor: JOURNAL_BLUE,
    minHeight: 56,
    width: 40,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingLeft: 18,
    paddingRight: 24,
    paddingTop: 10,
    paddingBottom: 140,
    flexGrow: 1,
  },
  writing: {
    fontFamily: "DMSans_400Regular",
    fontSize: 18,
    lineHeight: 25,
    color: JOURNAL_BLUE,
    textAlignVertical: "top",
    minHeight: 300,
    paddingHorizontal: 0,
    paddingTop: 12,
    paddingBottom: 40,
  },
  readOnly: {
    fontFamily: "DMSans_400Regular",
    fontSize: 18,
    lineHeight: 25,
    color: JOURNAL_BLUE,
    paddingTop: 12,
  },
  errorBox: {
    padding: 16,
    marginTop: 12,
    borderRadius: 16,
    backgroundColor: "#FFF3FB",
  },
  error: {
    fontFamily: "DMSans_400Regular",
    color: "#8E1748",
    fontSize: 14,
    lineHeight: 20,
  },
  retry: { paddingVertical: 12 },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
});
