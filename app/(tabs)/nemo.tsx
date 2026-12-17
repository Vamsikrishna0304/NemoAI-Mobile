import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { NemoMascot } from "../../src/components/NemoMascot";
import { useAuth } from "../../src/context/AuthContext";
import { getMobileApiBaseUrl } from "../../src/lib/apiBaseUrl";
import {
  ChatApiError,
  createClientMessageId,
  deleteChatConversation,
  listChatConversations,
  loadChatConversation,
  sendChatMessage,
  type ChatConversation,
  type ChatMessage,
} from "../../src/lib/chat";
import { formatChatTimestamp, getNemoExpression, suggestedQuestions } from "../../src/lib/chatPresentation";
import { theme } from "../../src/theme";

type ScreenMode = "conversation" | "history";

function apiConfigured() {
  try {
    getMobileApiBaseUrl(
      process.env.EXPO_PUBLIC_API_URL,
      process.env.NODE_ENV === "development",
    );
    return true;
  } catch {
    return false;
  }
}

function toPendingMessage(
  conversationId: string,
  clientMessageId: string,
  content: string,
): ChatMessage {
  return {
    id: clientMessageId,
    conversationId,
    role: "user",
    content,
    clientMessageId,
    createdAt: new Date().toISOString(),
    pending: true,
  };
}

export default function NemoScreen() {
  const { session, user } = useAuth();
  const { prompt, promptKey } = useLocalSearchParams<{ prompt?: string; promptKey?: string }>();
  const [mode, setMode] = useState<ScreenMode>("conversation");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationTitle, setConversationTitle] = useState("New conversation");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sendingMessageId, setSendingMessageId] = useState<string | null>(null);
  const [failedMessageId, setFailedMessageId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const activeUserId = useRef<string | null>(user?.id ?? null);
  const lastPrefilledPrompt = useRef<string | null>(null);
  activeUserId.current = user?.id ?? null;

  useEffect(() => {
    setMode("conversation");
    setConversationId(null);
    setConversationTitle("New conversation");
    setMessages([]);
    setInput("");
    setSendingMessageId(null);
    setFailedMessageId(null);
    setErrorMessage("");
    setConversations([]);
    setDeleteConfirmId(null);
  }, [user?.id]);

  useEffect(() => {
    if (typeof prompt !== "string" || !prompt.trim()) {
      lastPrefilledPrompt.current = null;
      return;
    }
    const requestKey = typeof promptKey === "string" ? promptKey : prompt;
    if (lastPrefilledPrompt.current === requestKey) return;
    lastPrefilledPrompt.current = requestKey;
    setMode("conversation");
    setConversationId(null);
    setConversationTitle("New conversation");
    setMessages([]);
    setInput(prompt.slice(0, 2000));
    setFailedMessageId(null);
    setErrorMessage("");
  }, [prompt, promptKey]);

  useEffect(() => {
    if (!messages.length && !sendingMessageId) return;
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages, sendingMessageId]);

  async function showHistory() {
    if (!session?.access_token) {
      setErrorMessage("Sign in to see your private chat history.");
      return;
    }
    setMode("history");
    setErrorMessage("");
    setConversations([]);
    setHistoryLoading(true);
    try {
      const result = await listChatConversations(session.access_token);
      if (activeUserId.current === user?.id) setConversations(result);
    } catch (error) {
      if (activeUserId.current === user?.id) {
        setErrorMessage(error instanceof Error ? error.message : "Nemo couldn't load your chat history.");
      }
    } finally {
      if (activeUserId.current === user?.id) setHistoryLoading(false);
    }
  }

  function startNewConversation() {
    setMode("conversation");
    setConversationId(null);
    setConversationTitle("New conversation");
    setMessages([]);
    setInput("");
    setFailedMessageId(null);
    setErrorMessage("");
  }

  async function openConversation(conversation: ChatConversation) {
    if (!session?.access_token) return;
    setConversationLoading(true);
    setErrorMessage("");
    try {
      const result = await loadChatConversation(session.access_token, conversation.id);
      if (activeUserId.current !== user?.id) return;
      setConversationId(result.conversation.id);
      setConversationTitle(result.conversation.title);
      const lastMessage = result.messages[result.messages.length - 1];
      const hasUnansweredMessage = lastMessage?.role === "user" && Boolean(lastMessage.clientMessageId);
      setMessages(hasUnansweredMessage
        ? result.messages.map((message, index) =>
            index === result.messages.length - 1 ? { ...message, failed: true } : message,
          )
        : result.messages);
      setFailedMessageId(hasUnansweredMessage ? lastMessage.clientMessageId : null);
      setMode("conversation");
    } catch (error) {
      if (activeUserId.current === user?.id) {
        setErrorMessage(error instanceof Error ? error.message : "Nemo couldn't load this conversation.");
      }
    } finally {
      if (activeUserId.current === user?.id) setConversationLoading(false);
    }
  }

  async function deleteConversation(conversation: ChatConversation) {
    if (!session?.access_token) return;
    setErrorMessage("");
    try {
      await deleteChatConversation(session.access_token, conversation.id);
      setConversations((current) => current.filter((item) => item.id !== conversation.id));
      setDeleteConfirmId(null);
      if (conversation.id === conversationId) startNewConversation();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Nemo couldn't delete this conversation.");
    }
  }

  async function submitMessage(text = input, retryMessage?: ChatMessage) {
    const content = text.trim();
    if (!content || sendingMessageId || !session?.access_token || !user) return;
    const requestId = retryMessage?.clientMessageId ?? createClientMessageId();
    if (!requestId) {
      setErrorMessage("This message can't be retried safely. Start a new conversation and try again.");
      return;
    }
    const requestUserId = user.id;
    const pending = retryMessage
      ? { ...retryMessage, failed: false, pending: true }
      : toPendingMessage(conversationId ?? "", requestId, content);
    setErrorMessage("");
    setFailedMessageId(null);
    setSendingMessageId(requestId);
    setMessages((current) => retryMessage
      ? current.map((item) => item.clientMessageId === requestId ? pending : item)
      : [...current, pending]);
    if (!retryMessage) setInput("");

    try {
      const result = await sendChatMessage(session.access_token, {
        conversationId,
        clientMessageId: requestId,
        message: content,
      });
      if (activeUserId.current !== requestUserId) return;
      setConversationId(result.conversationId);
      setConversationTitle((current) => current === "New conversation"
        ? content.replace(/\s+/g, " ").slice(0, 80)
        : current);
      setMessages((current) => [
        ...current.filter((item) => item.clientMessageId !== requestId),
        result.userMessage,
        result.assistantMessage,
      ]);
    } catch (error) {
      if (activeUserId.current !== requestUserId) return;
      if (error instanceof ChatApiError) {
        if (error.conversationId) setConversationId(error.conversationId);
        setMessages((current) => current.map((item) => item.clientMessageId === requestId
          ? { ...(error.userMessage ?? item), failed: true, pending: false }
          : item));
        setErrorMessage(error.message);
      } else {
        setMessages((current) => current.map((item) => item.clientMessageId === requestId
          ? { ...item, failed: true, pending: false }
          : item));
        setErrorMessage("Nemo couldn't send that message. Please retry.");
      }
      setFailedMessageId(requestId);
    } finally {
      if (activeUserId.current === requestUserId) setSendingMessageId(null);
    }
  }

  const expression = getNemoExpression(Boolean(sendingMessageId), messages, Boolean(errorMessage));

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.screen}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>YOUR FINANCIAL COMPANION</Text>
              <Text numberOfLines={1} style={styles.title}>
                {mode === "history" ? "Your conversations" : conversationTitle}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                disabled={Boolean(sendingMessageId) || conversationLoading}
                onPress={startNewConversation}
                style={styles.headerButton}
              >
                <Text style={styles.headerButtonText}>New</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={Boolean(sendingMessageId) || conversationLoading}
                onPress={() => mode === "history" ? setMode("conversation") : void showHistory()}
                style={styles.headerButton}
              >
                <Text style={styles.headerButtonText}>{mode === "history" ? "Chat" : "History"}</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.mascotRow}>
            <NemoMascot expression={expression} />
            <Text style={styles.mascotMessage}>
              {sendingMessageId
                ? "Let me think that through…"
                : expression === "encouraging"
                  ? "Small steps still move you forward."
                  : expression === "concerned"
                    ? "We can look at it together."
                    : "Your money questions are welcome."}
            </Text>
          </View>

          {!user ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>Sign in to chat privately with Nemo. Your financial data stays unavailable until you sign in.</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push("/(auth)/login")} style={styles.noticeAction}>
                <Text style={styles.noticeActionText}>Sign in</Text>
              </Pressable>
            </View>
          ) : null}
          {!apiConfigured() ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>Chat couldn't find the backend. Set EXPO_PUBLIC_API_URL in mobile/.env to your computer's LAN address on port 4000, then restart Expo.</Text>
            </View>
          ) : null}
          {errorMessage ? (
            <View accessibilityRole="alert" style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          {mode === "history" ? (
            <ScrollView contentContainerStyle={styles.historyList} showsVerticalScrollIndicator={false}>
              {historyLoading || conversationLoading ? (
                <ActivityIndicator color={theme.colors.mint} style={styles.loading} />
              ) : null}
              {!historyLoading && !conversations.length ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>No saved conversations yet</Text>
                  <Text style={styles.emptyText}>Start a chat and Nemo will keep it here for you.</Text>
                </View>
              ) : null}
              {conversations.map((conversation) => (
                <View key={conversation.id} style={styles.conversationCard}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={conversationLoading}
                    onPress={() => void openConversation(conversation)}
                    style={styles.conversationOpen}
                  >
                    <Text numberOfLines={2} style={styles.conversationTitle}>{conversation.title}</Text>
                    <Text style={styles.timestamp}>{formatChatTimestamp(conversation.updatedAt)}</Text>
                  </Pressable>
                  {deleteConfirmId === conversation.id ? (
                    <View style={styles.confirmActions}>
                      <Text style={styles.confirmText}>Delete this chat?</Text>
                      <Pressable accessibilityRole="button" onPress={() => void deleteConversation(conversation)}>
                        <Text style={styles.deleteText}>Delete</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" onPress={() => setDeleteConfirmId(null)}>
                        <Text style={styles.cancelText}>Cancel</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setDeleteConfirmId(conversation.id)}
                      style={styles.deleteButton}
                    >
                      <Text style={styles.deleteText}>Delete</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </ScrollView>
          ) : (
            <ScrollView
              ref={scrollRef}
              contentContainerStyle={styles.messageList}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => {
                if (messages.length || sendingMessageId) {
                  scrollRef.current?.scrollToEnd({ animated: true });
                }
              }}
              showsVerticalScrollIndicator={false}
            >
              {!messages.length ? (
                <View style={styles.welcome}>
                  <Text style={styles.welcomeTitle}>Hi, I'm Nemo.</Text>
                  <Text style={styles.welcomeText}>
                    Ask about the financial records you have saved. If something is missing, I'll ask rather than guess.
                  </Text>
                  <Text style={styles.suggestionsLabel}>YOU COULD ASK</Text>
                  <View style={styles.suggestions}>
                    {suggestedQuestions.map((question) => (
                      <Pressable
                        key={question}
                        accessibilityRole="button"
                        disabled={!user || !session?.access_token || !apiConfigured()}
                        onPress={() => void submitMessage(question)}
                        style={styles.suggestion}
                      >
                        <Text style={styles.suggestionText}>{question}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                messages.map((message) => (
                  <View
                    key={message.id}
                    style={[styles.messageRow, message.role === "user" && styles.userMessageRow]}
                  >
                    <View style={[styles.bubble, message.role === "user" ? styles.userBubble : styles.assistantBubble]}>
                      <Text style={[styles.messageText, message.role === "user" && styles.userMessageText]}>
                        {message.content}
                      </Text>
                      <Text style={[styles.timestamp, message.role === "user" && styles.userTimestamp]}>
                        {message.pending ? "Sending…" : formatChatTimestamp(message.createdAt)}
                      </Text>
                    </View>
                    {message.clientMessageId === failedMessageId && message.failed ? (
                      <Pressable
                        accessibilityRole="button"
                        disabled={Boolean(sendingMessageId) || !apiConfigured()}
                        onPress={() => void submitMessage(message.content, message)}
                        style={styles.retryButton}
                      >
                        <Text style={styles.retryText}>Retry</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))
              )}
              {sendingMessageId ? (
                <View accessibilityLiveRegion="polite" style={styles.typingRow}>
                  <ActivityIndicator color={theme.colors.mint} size="small" />
                  <Text style={styles.typingText}>Nemo is thinking…</Text>
                </View>
              ) : null}
            </ScrollView>
          )}

          {mode === "conversation" ? (
            <View style={styles.composerArea}>
              <Text style={styles.disclosure}>
                When you send a message, Gemini receives your question, recorded transaction summaries, budgets you set, goal progress, and selected onboarding details (employment, financial estimates, savings/debt, goals and challenges). Names, payment methods, transaction descriptions and PDFs are excluded. Your calendar timezone only aligns periods; Nemo does not connect to your bank.
              </Text>
              <View style={styles.composer}>
                <TextInput
                  accessibilityLabel="Message Nemo"
                  editable={Boolean(user && session?.access_token) && !sendingMessageId}
                  maxLength={2000}
                  multiline
                  onChangeText={setInput}
                  onSubmitEditing={() => void submitMessage()}
                  placeholder="Ask Nemo about your finances…"
                  placeholderTextColor={theme.colors.subtle}
                  returnKeyType="send"
                  selectionColor={theme.colors.mint}
                  style={styles.input}
                  value={input}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Send message"
                  accessibilityState={{ disabled: !input.trim() || Boolean(sendingMessageId) || !user }}
                  disabled={!input.trim() || Boolean(sendingMessageId) || !user || !session?.access_token}
                  onPress={() => void submitMessage()}
                  style={[styles.sendButton, (!input.trim() || sendingMessageId || !user) && styles.sendDisabled]}
                >
                  {sendingMessageId
                    ? <ActivityIndicator color={theme.colors.background} size="small" />
                    : <Text style={styles.sendGlyph}>↑</Text>}
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.colors.background },
  keyboard: { flex: 1 },
  screen: { flex: 1, width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: 16 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  headerCopy: { flex: 1, minWidth: 0, paddingRight: 8 },
  eyebrow: { color: theme.colors.mintText, fontSize: 9, fontWeight: "800", letterSpacing: 1.4 },
  title: { color: theme.colors.text, fontSize: 18, fontWeight: "800", marginTop: 4 },
  headerActions: { flexDirection: "row", gap: 8 },
  headerButton: { backgroundColor: theme.colors.panel, borderWidth: 1, borderColor: theme.colors.border, paddingVertical: 8, paddingHorizontal: 11, borderRadius: 12 },
  headerButtonText: { color: theme.colors.mint, fontSize: 12, fontWeight: "700" },
  mascotRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9 },
  mascotMessage: { flex: 1, color: theme.colors.muted, fontSize: 12, lineHeight: 18 },
  notice: { backgroundColor: theme.colors.panel, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 14, padding: 11, marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  noticeText: { color: theme.colors.muted, fontSize: 11, lineHeight: 16, flex: 1 },
  noticeAction: { padding: 8 },
  noticeActionText: { color: theme.colors.mint, fontSize: 12, fontWeight: "800" },
  errorBanner: { backgroundColor: theme.colors.dangerBackground, borderColor: theme.colors.danger, borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
  errorText: { color: theme.colors.danger, fontSize: 12, lineHeight: 17 },
  messageList: { flexGrow: 1, justifyContent: "flex-end", paddingVertical: 14, gap: 12 },
  welcome: { paddingVertical: 10 },
  welcomeTitle: { color: theme.colors.text, fontSize: 22, fontWeight: "800" },
  welcomeText: { color: theme.colors.muted, fontSize: 13, lineHeight: 20, marginTop: 8, maxWidth: 560 },
  suggestionsLabel: { color: theme.colors.subtle, fontSize: 9, fontWeight: "800", letterSpacing: 1.2, marginTop: 22, marginBottom: 10 },
  suggestions: { gap: 8 },
  suggestion: { backgroundColor: theme.colors.panel, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 14, padding: 12 },
  suggestionText: { color: theme.colors.text, fontSize: 12, lineHeight: 17 },
  messageRow: { alignItems: "flex-start", gap: 5 },
  userMessageRow: { alignItems: "flex-end" },
  bubble: { maxWidth: "88%", borderRadius: 16, paddingHorizontal: 13, paddingTop: 10, paddingBottom: 7 },
  userBubble: { backgroundColor: theme.colors.panelRaised, borderBottomRightRadius: 5 },
  assistantBubble: { backgroundColor: theme.colors.panel, borderWidth: 1, borderColor: theme.colors.border, borderBottomLeftRadius: 5 },
  messageText: { color: theme.colors.text, fontSize: 13, lineHeight: 19, flexShrink: 1 },
  userMessageText: { color: theme.colors.mintSoft },
  timestamp: { color: theme.colors.subtle, fontSize: 9, marginTop: 5, alignSelf: "flex-end" },
  userTimestamp: { color: "#A1CFC8" },
  retryButton: { paddingVertical: 5, paddingHorizontal: 10 },
  retryText: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  typingRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 10, paddingHorizontal: 12 },
  typingText: { color: theme.colors.muted, fontSize: 12 },
  composerArea: { borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 8, paddingBottom: 5 },
  disclosure: { color: theme.colors.subtle, fontSize: 9, lineHeight: 13, marginBottom: 7 },
  composer: { flexDirection: "row", alignItems: "flex-end", backgroundColor: theme.colors.panel, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 16, padding: 6, gap: 7 },
  input: { flex: 1, color: theme.colors.text, fontSize: 13, lineHeight: 19, maxHeight: 100, paddingHorizontal: 8, paddingTop: 9, paddingBottom: 8, minHeight: 40 },
  sendButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: theme.colors.mint, alignItems: "center", justifyContent: "center" },
  sendDisabled: { opacity: 0.45 },
  sendGlyph: { color: theme.colors.background, fontSize: 23, lineHeight: 27, fontWeight: "800" },
  historyList: { flexGrow: 1, paddingVertical: 12, gap: 8 },
  loading: { margin: 20 },
  emptyState: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28 },
  emptyTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800", textAlign: "center" },
  emptyText: { color: theme.colors.muted, fontSize: 12, textAlign: "center", marginTop: 8, lineHeight: 18 },
  conversationCard: { backgroundColor: theme.colors.panel, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, padding: 12 },
  conversationOpen: { gap: 5 },
  conversationTitle: { color: theme.colors.text, fontSize: 13, lineHeight: 18, fontWeight: "700" },
  deleteButton: { alignSelf: "flex-start", marginTop: 8, paddingVertical: 4 },
  deleteText: { color: theme.colors.danger, fontSize: 11, fontWeight: "800" },
  confirmActions: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 9 },
  confirmText: { color: theme.colors.muted, fontSize: 11, flex: 1 },
  cancelText: { color: theme.colors.mint, fontSize: 11, fontWeight: "700" },
});
