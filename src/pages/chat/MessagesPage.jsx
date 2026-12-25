import ChatInbox from '../../components/chat/ChatInbox.jsx';

export default function MessagesPage({ initialFilter = 'ALL' }) {
  return <ChatInbox initialFilter={initialFilter} />;
}
