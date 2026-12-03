// The update notice under the title bar, and the release notes dialog.

import { Scroll, Text, View } from "nsh";
import { Dialog } from "nsh/base";
import { Button, IconButton } from "./controls";
import { Icon } from "./Icon";
import { formatBytes, t } from "./i18n";
import { phone } from "./layout";
import { palette } from "./theme";
import {
  bannerVisible,
  installUpdate,
  notesOpen,
  openReleasePage,
  skipUpdate,
  updateDismissed,
  updateInfo,
  updateStatus,
} from "./updates";

export function UpdateBanner() {
  const p = palette;
  const info = updateInfo;
  const busy = () => updateStatus() === "downloading";
  const message = () => {
    if (updateStatus() === "downloading") return t("update.downloading");
    if (updateStatus() === "portable") return t("update.portable", { version: info()?.latest ?? "" });
    return t("update.banner", { version: info()?.latest ?? "", size: info()?.size ? formatBytes(info()!.size) : "" }).trim();
  };
  return (
    <View>
    {bannerVisible() ? (
    <View
      role="alert"
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 10,
        paddingHorizontal: phone() ? 12 : 18,
        paddingVertical: 8,
        backgroundColor: p().accentSoft,
        borderBottomWidth: 1,
        borderColor: p().border,
      }}
    >
      <Icon name="download" size={18} color={p().accent} />
      <Text style={{ flex: 1, minWidth: 180, fontSize: 13.5, fontWeight: "600", color: p().text }}>{message()}</Text>
      {updateStatus() === "portable" ? null : (
        <Button compact kind="primary" icon="download" label={busy() ? t("update.working") : t("update.now")} onPress={() => (busy() ? undefined : installUpdate())} />
      )}
      <Button compact kind="ghost" label={t("update.notes")} onPress={() => notesOpen.set(true)} />
      {busy() ? null : <Button compact kind="ghost" label={t("update.skip")} onPress={skipUpdate} />}
      {busy() ? null : <IconButton icon="close" size={16} label={t("update.later")} onPress={() => updateDismissed.set(true)} />}
    </View>
    ) : null}
    </View>
  );
}

export function UpdateNotes() {
  const p = palette;
  return (
    <Dialog
      open={notesOpen()}
      animation="fade"
      onOpenChange={(e) => notesOpen.set(e.open)}
      backdropStyle={{ backgroundColor: p().overlay }}
      style={{
        width: 560,
        maxWidth: "92%",
        maxHeight: "80%",
        alignSelf: "center",
        marginVertical: "auto",
        borderRadius: 16,
        backgroundColor: p().page,
        borderWidth: 1,
        borderColor: p().border,
        overflow: "hidden",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderColor: p().divider }}>
        <Text role="header" style={{ fontSize: 16, fontWeight: "700", color: p().text }}>
          {t("update.notesTitle", { version: updateInfo()?.latest ?? "" })}
        </Text>
        <IconButton icon="close" label={t("action.close")} onPress={() => notesOpen.set(false)} />
      </View>
      <Scroll style={{ flexShrink: 1 }} contentStyle={{ padding: 20, gap: 16 }}>
        <Text style={{ fontSize: 13.5, lineHeight: 21, color: p().textSoft, writingDirection: "auto", userSelect: "text" }}>
          {updateInfo()?.notes || t("update.noNotes")}
        </Text>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Button compact kind="primary" icon="download" label={t("update.now")} onPress={() => { notesOpen.set(false); installUpdate(); }} />
          <Button compact label={t("update.releasePage")} onPress={openReleasePage} />
        </View>
      </Scroll>
    </Dialog>
  );
}
