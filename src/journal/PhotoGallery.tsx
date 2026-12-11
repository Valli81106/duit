import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import X from "lucide-react-native/icons/x";
import Trash2 from "lucide-react-native/icons/trash-2";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Photo } from "./types";
import { JournalPhoto } from "./Photos";

export function PhotoGallery({
  photos,
  scope,
  initialIndex,
  onClose,
  onDelete,
}: {
  photos: Photo[];
  scope: string;
  initialIndex: number;
  onClose: () => void;
  onDelete?: (photo: Photo) => Promise<void>;
}) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(initialIndex);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pictureHeight, setPictureHeight] = useState(1);
  const list = useRef<FlatList<Photo>>(null);
  const selected = Math.min(index, photos.length - 1);
  useEffect(() => {
    if (!photos.length) {
      onClose();
      return;
    }
    setIndex(selected);
    list.current?.scrollToOffset({ offset: selected * width, animated: false });
  }, [photos.length, width]);
  const move = (next: number) => {
    setConfirming(false);
    setError("");
    setIndex(next);
    list.current?.scrollToOffset({ offset: next * width, animated: true });
  };
  const remove = async () => {
    if (!onDelete || busy || !photos[selected]) return;
    setBusy(true);
    setError("");
    try {
      await onDelete(photos[selected]);
      setConfirming(false);
    } catch {
      setError("Could not remove this photo. Please retry.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo gallery"
            onPress={onClose}
            style={styles.control}
          >
            <X color="white" size={26} />
          </Pressable>
          <Text accessibilityLiveRegion="polite" style={styles.counter}>
            {photos.length ? selected + 1 : 0} / {photos.length}
          </Text>
          {onDelete ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete this photo"
              disabled={busy}
              onPress={() => setConfirming(true)}
              style={styles.control}
            >
              <Trash2 color="#FD85DF" size={24} />
            </Pressable>
          ) : (
            <View style={styles.control} />
          )}
        </View>
        <FlatList
          onLayout={(event) =>
            setPictureHeight(event.nativeEvent.layout.height)
          }
          ref={list}
          data={photos}
          horizontal
          pagingEnabled
          scrollEnabled={!busy && !confirming}
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={initialIndex}
          keyExtractor={(photo) => photo.id}
          getItemLayout={(_, item) => ({
            length: width,
            offset: item * width,
            index: item,
          })}
          onMomentumScrollEnd={(event) => {
            setIndex(
              Math.max(
                0,
                Math.min(
                  photos.length - 1,
                  Math.round(event.nativeEvent.contentOffset.x / width),
                ),
              ),
            );
            setConfirming(false);
            setError("");
          }}
          renderItem={({ item }) => (
            <View style={{ width, height: pictureHeight }}>
              <JournalPhoto photo={item} scope={scope} fullSize />
            </View>
          )}
          style={styles.pictures}
        />
        {confirming && onDelete ? (
          <View style={styles.confirmation}>
            <Text style={styles.copy}>Remove this photo from today's log?</Text>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => setConfirming(false)}
                style={styles.control}
              >
                <Text style={styles.copy}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm remove photo"
                disabled={busy}
                onPress={() => void remove()}
                style={styles.remove}
              >
                {busy ? (
                  <ActivityIndicator color="black" />
                ) : (
                  <Text style={styles.removeText}>Remove photo</Text>
                )}
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.navigation}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous photo"
              disabled={selected <= 0 || busy}
              onPress={() => move(selected - 1)}
              style={[styles.control, selected <= 0 && styles.disabled]}
            >
              <ChevronLeft color="white" size={28} />
            </Pressable>
            <Text style={styles.copy}>Swipe to browse</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next photo"
              disabled={selected >= photos.length - 1 || busy}
              onPress={() => move(selected + 1)}
              style={[
                styles.control,
                selected >= photos.length - 1 && styles.disabled,
              ]}
            >
              <ChevronRight color="white" size={28} />
            </Pressable>
          </View>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
      </SafeAreaView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "black" },
  toolbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  control: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  counter: { color: "white", fontSize: 17, fontFamily: "DMSans_500Medium" },
  pictures: { flex: 1 },
  navigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  disabled: { opacity: 0.3 },
  copy: { color: "white", fontSize: 15, fontFamily: "DMSans_400Regular" },
  confirmation: { padding: 20, gap: 12 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 24 },
  remove: {
    backgroundColor: "#FD85DF",
    borderRadius: 24,
    paddingHorizontal: 20,
    minHeight: 48,
    justifyContent: "center",
  },
  removeText: { fontFamily: "DMSans_500Medium", fontSize: 15 },
  error: { color: "#FD85DF", padding: 20, fontSize: 15 },
});
