import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listOrganizationEmployees } from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { listTeams } from '../../services/teamService.js';
import {
  addParticipant,
  createConversation,
  deleteMessage,
  editMessage,
  listConversations,
  listMessages,
  markMessageRead,
  removeParticipant,
  sendMessage,
  updateConversation,
  uploadMessageAttachment,
} from '../../services/chatService.js';
import { useConversationSocket, usePresenceSocket } from '../../hooks/useChatSocket.js';
import { mergeMessageUnique, prependMessagesUnique } from '../../utils/chatHelpers.js';
import ConversationList from './ConversationList.jsx';
import ChatWindow from './ChatWindow.jsx';
import ChannelDetails from './ChannelDetails.jsx';
import GroupConversationModal from './GroupConversationModal.jsx';

export default function ChatInbox({ initialFilter = 'ALL' }) {
  const { conversationId: routeConvId } = useParams();
  const navigate = useNavigate();
  const { activeOrgId, showToast } = useOrganization();
  const currentActorId = 1; // Development identity (replaced by JWT auth in final phase)

  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(routeConvId ? Number(routeConvId) : null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [composerError, setComposerError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState(initialFilter);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(routeConvId));

  const [organizationMembers, setOrganizationMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [typingMap, setTypingMap] = useState({});
  const typingClearTimers = useRef(new Map());

  const onlineMemberIds = usePresenceSocket({
    organizationId: activeOrgId,
    actorId: currentActorId,
  });

  const loadInbox = useCallback(
    async (preferredId = null) => {
      setLoadingList(true);
      try {
        const data = await listConversations(
          { organization: activeOrgId || undefined },
          currentActorId
        );
        const rows = Array.isArray(data?.results) ? data.results : [];
        setConversations(rows);
        setSelectedId((prev) => {
          const target = preferredId ?? (routeConvId ? Number(routeConvId) : prev);
          if (target && rows.some((c) => Number(c.id) === Number(target))) {
            return Number(target);
          }
          return rows[0]?.id ?? null;
        });
      } catch {
        showToast('Failed to load conversations.', 'error');
      } finally {
        setLoadingList(false);
      }
    },
    [activeOrgId, currentActorId, routeConvId, showToast]
  );

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    if (!activeOrgId) return;
    let active = true;
    Promise.all([
      listOrganizationEmployees(activeOrgId, { page_size: 50 }).catch(() => ({ results: [] })),
      listProjects({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
      listTeams({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
    ]).then(([empRes, projRes, teamRes]) => {
      if (!active) return;
      setOrganizationMembers(empRes?.results || []);
      setProjects(projRes?.results || []);
      setTeams(teamRes?.results || []);
    });
    return () => {
      active = false;
    };
  }, [activeOrgId]);

  const loadMessagesForConversation = useCallback(
    async (convId) => {
      if (!convId) {
        setMessages([]);
        setHasMore(false);
        return;
      }
      setLoadingMessages(true);
      setComposerError('');
      try {
        const data = await listMessages(convId, { limit: 30 }, currentActorId);
        const rows = Array.isArray(data?.results) ? data.results : [];
        setMessages(rows);
        setHasMore(Boolean(data?.has_more));

        const newest = rows[rows.length - 1];
        if (newest && Number(newest.sender) !== Number(currentActorId)) {
          markMessageRead(newest.id, currentActorId).catch(() => {});
          setConversations((prev) =>
            prev.map((c) =>
              Number(c.id) === Number(convId) ? { ...c, unread_count: 0 } : c
            )
          );
        }
      } catch {
        showToast('Could not load message history.', 'error');
      } finally {
        setLoadingMessages(false);
      }
    },
    [currentActorId, showToast]
  );

  useEffect(() => {
    setTypingMap({});
    loadMessagesForConversation(selectedId);
  }, [selectedId, loadMessagesForConversation]);

  const handleSocketEvent = useCallback(
    (event) => {
      if (!event?.type) return;

      if (event.type === 'connection.reconnected') {
        loadMessagesForConversation(selectedId);
        loadInbox(selectedId);
        return;
      }

      if (event.type === 'message.created' && event.data) {
        const msg = event.data;
        setMessages((prev) => mergeMessageUnique(prev, msg));
        setConversations((prev) =>
          prev
            .map((c) =>
              Number(c.id) === Number(msg.conversation)
                ? {
                    ...c,
                    last_message: msg,
                    updated_at: msg.created_at,
                    unread_count:
                      Number(msg.sender) !== Number(currentActorId) &&
                      Number(c.id) !== Number(selectedId)
                        ? Number(c.unread_count || 0) + 1
                        : 0,
                  }
                : c
            )
            .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        );
        if (Number(msg.sender) !== Number(currentActorId)) {
          markMessageRead(msg.id, currentActorId).catch(() => {});
        }
        return;
      }

      if (
        (event.type === 'message.updated' || event.type === 'message.deleted') &&
        event.data
      ) {
        const msg = event.data;
        setMessages((prev) => mergeMessageUnique(prev, msg));
        setConversations((prev) =>
          prev.map((c) =>
            Number(c.id) === Number(msg.conversation) &&
            Number(c.last_message?.id) === Number(msg.id)
              ? { ...c, last_message: msg }
              : c
          )
        );
        return;
      }

      if (event.type === 'message.read' && event.data) {
        const rr = event.data;
        setMessages((prev) =>
          prev.map((m) => {
            if (Number(m.id) !== Number(rr.message)) return m;
            const exists = (m.read_receipts || []).some(
              (r) =>
                Number(r.organization_membership) === Number(rr.organization_membership)
            );
            if (exists) return m;
            return { ...m, read_receipts: [...(m.read_receipts || []), rr] };
          })
        );
        return;
      }

      if (event.type === 'typing.update' && event.data) {
        const { member_id, full_name, is_typing } = event.data;
        if (Number(member_id) === Number(currentActorId)) return;
        if (typingClearTimers.current.has(member_id)) {
          window.clearTimeout(typingClearTimers.current.get(member_id));
        }
        setTypingMap((prev) => {
          const next = { ...prev };
          if (is_typing) {
            next[member_id] = { id: member_id, full_name: full_name || 'Someone' };
          } else {
            delete next[member_id];
          }
          return next;
        });
        if (is_typing) {
          const timer = window.setTimeout(() => {
            setTypingMap((prev) => {
              const next = { ...prev };
              delete next[member_id];
              return next;
            });
          }, 4000);
          typingClearTimers.current.set(member_id, timer);
        }
        return;
      }

      if (event.type === 'conversation.updated' && event.data) {
        setConversations((prev) =>
          prev.map((c) => (Number(c.id) === Number(event.data.id) ? event.data : c))
        );
        return;
      }

      if (event.type === 'participant.joined' || event.type === 'participant.left') {
        loadInbox(selectedId);
      }
    },
    [currentActorId, loadInbox, loadMessagesForConversation, selectedId]
  );

  const { status: socketStatus, sendTyping } = useConversationSocket({
    conversationId: selectedId,
    actorId: currentActorId,
    onEvent: handleSocketEvent,
  });

  const selectedConversation = useMemo(
    () => conversations.find((c) => Number(c.id) === Number(selectedId)) || null,
    [conversations, selectedId]
  );

  const canManageSelected = useMemo(() => {
    if (!selectedConversation) return false;
    if (selectedConversation.conversation_type === 'DIRECT') return false;
    if (Number(selectedConversation.created_by) === Number(currentActorId)) return true;
    const myPart = (selectedConversation.participants || []).find(
      (p) => Number(p.organization_membership) === Number(currentActorId)
    );
    return myPart?.role === 'admin' || myPart?.member?.role === 'organization_admin';
  }, [selectedConversation, currentActorId]);

  const handleSelectConversation = (convId) => {
    setSelectedId(Number(convId));
    setMobileShowChat(true);
    setConversations((prev) =>
      prev.map((c) => (Number(c.id) === Number(convId) ? { ...c, unread_count: 0 } : c))
    );
    if (routeConvId) {
      navigate(`/messages/${convId}`, { replace: true });
    }
  };

  const handleLoadOlder = async () => {
    if (!selectedId || messages.length === 0 || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const oldestId = messages[0].id;
      const data = await listMessages(
        selectedId,
        { limit: 30, before: oldestId },
        currentActorId
      );
      setMessages((prev) => prependMessagesUnique(prev, data?.results || []));
      setHasMore(Boolean(data?.has_more));
    } catch {
      showToast('Failed to load earlier messages.', 'error');
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSendMessage = async ({ content, file }) => {
    if (!selectedId) return;
    setComposerError('');
    setSending(true);
    const clientKey = `tmp-${Date.now()}`;
    const optimistic = {
      id: clientKey,
      clientKey,
      conversation: selectedId,
      sender: currentActorId,
      sender_detail: organizationMembers.find((m) => Number(m.id) === Number(currentActorId)) || {
        full_name: 'Alex Rivera',
      },
      message_type: file ? (file.type.startsWith('image/') ? 'IMAGE' : 'FILE') : 'TEXT',
      content: content || '',
      created_at: new Date().toISOString(),
      attachments: [],
      read_receipts: [],
      localStatus: 'sending',
      _retryPayload: { content, file },
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      const created = await sendMessage(
        selectedId,
        {
          content,
          has_attachment: Boolean(file),
          message_type: file ? (file.type.startsWith('image/') ? 'IMAGE' : 'FILE') : 'TEXT',
        },
        currentActorId
      );

      let finalMsg = created;
      if (file) {
        setUploadProgress(5);
        const uploadedAttachment = await uploadMessageAttachment(
          created.id,
          file,
          currentActorId,
          setUploadProgress
        );
        setUploadProgress(null);
        finalMsg = {
          ...created,
          message_type: uploadedAttachment?.mime_type?.startsWith('image/') ? 'IMAGE' : 'FILE',
          attachments: [...(created.attachments || []), uploadedAttachment].filter(Boolean),
        };
      }

      setMessages((prev) => {
        const withoutTmp = prev.filter((m) => m.clientKey !== clientKey);
        return mergeMessageUnique(withoutTmp, finalMsg);
      });
    } catch (err) {
      setUploadProgress(null);
      const msg = err?.response?.data?.message || 'Failed to send message.';
      setComposerError(msg);
      setMessages((prev) =>
        prev.map((m) => (m.clientKey === clientKey ? { ...m, localStatus: 'failed' } : m))
      );
    } finally {
      setSending(false);
    }
  };

  const handleRetryMessage = async (failedMsg) => {
    setMessages((prev) => prev.filter((m) => m.clientKey !== failedMsg.clientKey));
    await handleSendMessage(failedMsg._retryPayload || { content: failedMsg.content });
  };

  const handleEditMessage = async (messageId, newContent) => {
    const updated = await editMessage(messageId, newContent, currentActorId);
    setMessages((prev) => mergeMessageUnique(prev, updated));
  };

  const handleDeleteMessage = async (messageId) => {
    const deleted = await deleteMessage(messageId, currentActorId);
    setMessages((prev) => mergeMessageUnique(prev, deleted));
  };

  const handleCreateConversation = async (payload) => {
    const created = await createConversation(
      { ...payload, organization: activeOrgId || undefined },
      currentActorId
    );
    await loadInbox(created.id);
    setSelectedId(created.id);
    setMobileShowChat(true);
    showToast('Conversation ready.', 'success');
  };

  const handleUpdateConversation = async (payload) => {
    if (!selectedId) return;
    const updated = await updateConversation(selectedId, payload, currentActorId);
    setConversations((prev) =>
      prev.map((c) => (Number(c.id) === Number(updated.id) ? updated : c))
    );
    showToast('Conversation details updated.', 'success');
  };

  const handleAddParticipant = async (memberId) => {
    if (!selectedId) return;
    await addParticipant(
      selectedId,
      { organization_membership: memberId },
      currentActorId
    );
    await loadInbox(selectedId);
    showToast('Participant added.', 'success');
  };

  const handleRemoveParticipant = async (participantId) => {
    if (!selectedId) return;
    await removeParticipant(selectedId, participantId, currentActorId);
    await loadInbox(selectedId);
    showToast('Participant removed.', 'success');
  };

  const typingUsers = Object.values(typingMap);

  return (
    <div className="flex h-full w-full overflow-hidden bg-white">
      <div
        className={`h-full w-full shrink-0 md:w-80 lg:w-80 ${
          mobileShowChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        <ConversationList
          conversations={conversations}
          currentActorId={currentActorId}
          organizationId={activeOrgId}
          selectedConversationId={selectedId}
          onlineMemberIds={onlineMemberIds}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          filterType={filterType}
          onFilterTypeChange={setFilterType}
          onSelectConversation={handleSelectConversation}
          onOpenNewModal={() => setNewModalOpen(true)}
          loading={loadingList}
        />
      </div>

      <div
        className={`flex h-full min-w-0 flex-1 ${
          mobileShowChat ? 'flex' : 'hidden md:flex'
        }`}
      >
        <ChatWindow
          conversation={selectedConversation}
          messages={messages}
          currentActorId={currentActorId}
          canManage={canManageSelected}
          onlineMemberIds={onlineMemberIds}
          typingUsers={typingUsers}
          socketStatus={socketStatus}
          hasMore={hasMore}
          loadingMessages={loadingMessages}
          loadingOlder={loadingOlder}
          sending={sending}
          uploadProgress={uploadProgress}
          composerError={composerError}
          detailsOpen={detailsOpen}
          onToggleDetails={() => setDetailsOpen((prev) => !prev)}
          onBackMobile={() => setMobileShowChat(false)}
          onLoadOlder={handleLoadOlder}
          onSendMessage={handleSendMessage}
          onEditMessage={handleEditMessage}
          onDeleteMessage={handleDeleteMessage}
          onRetryMessage={handleRetryMessage}
          onTypingChange={sendTyping}
        />

        {detailsOpen && selectedConversation ? (
          <div className="hidden h-full w-72 shrink-0 lg:flex">
            <ChannelDetails
              conversation={selectedConversation}
              messages={messages}
              organizationMembers={organizationMembers}
              onlineMemberIds={onlineMemberIds}
              currentActorId={currentActorId}
              canManage={canManageSelected}
              onClose={() => setDetailsOpen(false)}
              onUpdateConversation={handleUpdateConversation}
              onAddParticipant={handleAddParticipant}
              onRemoveParticipant={handleRemoveParticipant}
            />
          </div>
        ) : null}
      </div>

      {detailsOpen && selectedConversation ? (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 lg:hidden">
          <div className="h-full w-80 max-w-full">
            <ChannelDetails
              conversation={selectedConversation}
              messages={messages}
              organizationMembers={organizationMembers}
              onlineMemberIds={onlineMemberIds}
              currentActorId={currentActorId}
              canManage={canManageSelected}
              onClose={() => setDetailsOpen(false)}
              onUpdateConversation={handleUpdateConversation}
              onAddParticipant={handleAddParticipant}
              onRemoveParticipant={handleRemoveParticipant}
            />
          </div>
        </div>
      ) : null}

      <GroupConversationModal
        isOpen={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        organizationMembers={organizationMembers}
        projects={projects}
        teams={teams}
        currentActorId={currentActorId}
        onCreate={handleCreateConversation}
      />
    </div>
  );
}
