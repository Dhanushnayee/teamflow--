import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  createAiConversation,
  deleteAiConversation,
  getAiConversation,
  getAiStatus,
  listAiConversations,
  sendAiMessage,
  streamAiMessage,
  updateAiConversation,
} from '../../services/aiService.js';
import { formatAiErrorMessage } from '../../utils/aiHelpers.js';
import AIAssistantLayout from '../../components/ai/AIAssistantLayout.jsx';
import AIChatWindow from '../../components/ai/AIChatWindow.jsx';
import AIConversationList from '../../components/ai/AIConversationList.jsx';

export default function AIAssistantDashboardPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useOrganization();
  const [status, setStatus] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [streaming, setStreaming] = useState(true);
  const [streamingText, setStreamingText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const streamAbortRef = useRef(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await listAiConversations();
      setConversations(res?.results || []);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    getAiStatus().then(setStatus).catch(() => {});
    loadConversations();
    return () => {
      streamAbortRef.current?.abort();
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!conversationId) {
      setActiveConv(null);
      setMessages([]);
      return;
    }
    const controller = new AbortController();
    getAiConversation(conversationId, controller.signal)
      .then((conv) => {
        setActiveConv(conv);
        setMessages(conv.messages || []);
      })
      .catch((err) => {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(formatAiErrorMessage(err, 'Unable to load conversation.'));
        }
      });
    return () => controller.abort();
  }, [conversationId]);

  async function handleNewConversation() {
    setError('');
    try {
      const created = await createAiConversation({ title: 'New AI Conversation' });
      await loadConversations();
      navigate(`/ai/conversations/${created.id}`);
    } catch (err) {
      setError(formatAiErrorMessage(err));
    }
  }

  async function handleRename(id, title) {
    try {
      const updated = await updateAiConversation(id, { title });
      if (activeConv?.id === id) setActiveConv(updated);
      await loadConversations();
    } catch (err) {
      showToast(formatAiErrorMessage(err), 'error');
    }
  }

  async function handleDelete(id) {
    try {
      await deleteAiConversation(id);
      if (activeConv?.id === id) {
        setActiveConv(null);
        setMessages([]);
        navigate('/ai');
      }
      await loadConversations();
      showToast('Conversation deleted.');
    } catch (err) {
      showToast(formatAiErrorMessage(err), 'error');
    }
  }

  async function handleClear() {
    if (!activeConv) return;
    try {
      const updated = await updateAiConversation(activeConv.id, { clear_messages: true });
      setActiveConv(updated);
      setMessages([]);
      await loadConversations();
      showToast('Conversation messages cleared.');
    } catch (err) {
      showToast(formatAiErrorMessage(err), 'error');
    }
  }

  async function handleSend(text) {
    setError('');
    setLoading(true);
    setStreamingText('');
    let targetConv = activeConv;

    try {
      if (!targetConv) {
        targetConv = await createAiConversation({ title: text.slice(0, 64) });
        setActiveConv(targetConv);
        navigate(`/ai/conversations/${targetConv.id}`, { replace: true });
      }

      if (streaming) {
        const controller = new AbortController();
        streamAbortRef.current = controller;
        setMessages((prev) => [
          ...prev,
          { id: `local-${Date.now()}`, role: 'user', content: text, metadata: {} },
        ]);
        let doneResult = null;
        let streamErr = null;
        await streamAiMessage(targetConv.id, text, {
          signal: controller.signal,
          onDelta: (delta) => setStreamingText((prev) => prev + delta),
          onDone: (res) => {
            doneResult = res;
          },
          onError: (err) => {
            streamErr = err;
          },
        });
        setStreamingText('');
        if (streamErr) {
          setError(formatAiErrorMessage(streamErr));
        } else if (doneResult) {
          setMessages((prev) => [
            ...prev.filter((m) => !String(m.id).startsWith('local-')),
            doneResult.user_message,
            doneResult.assistant_message,
          ]);
          if (doneResult.conversation) setActiveConv((c) => ({ ...c, ...doneResult.conversation }));
        }
      } else {
        const res = await sendAiMessage(targetConv.id, text);
        setMessages((prev) => [...prev, res.user_message, res.assistant_message]);
        if (res.conversation) setActiveConv((c) => ({ ...c, ...res.conversation }));
      }
      await loadConversations();
    } catch (err) {
      setStreamingText('');
      if (err?.name !== 'AbortError') {
        setError(formatAiErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AIAssistantLayout
      title="AI Assistant"
      subtitle="Chat with your TeamFlow workspace using live authorized tasks, projects, meetings, and search records."
    >
      {status && !status.configured && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            Live Gemini responses require a configured server-side <strong>GEMINI_API_KEY</strong>{' '}
            in <strong>Settings &gt; Secrets</strong>. Conversation history, verified metrics, and
            task prioritization remain available.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
        <AIConversationList
          conversations={conversations}
          activeId={activeConv?.id || null}
          onSelect={(id) => navigate(`/ai/conversations/${id}`)}
          onCreate={handleNewConversation}
          onRename={handleRename}
          onDelete={handleDelete}
        />
        <AIChatWindow
          conversation={activeConv}
          messages={messages}
          streamingText={streamingText}
          loading={loading}
          error={error}
          streaming={streaming}
          onToggleStreaming={setStreaming}
          onSend={handleSend}
          onClear={handleClear}
        />
      </div>
    </AIAssistantLayout>
  );
}
