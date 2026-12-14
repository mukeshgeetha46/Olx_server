import { DataTypes } from 'sequelize';

export async function up(query) {
  const columns = await query.describeTable('conversations');
  const watermark = { type: DataTypes.INTEGER.UNSIGNED, allowNull: true };
  if (!columns.buyer_read_message_id) await query.addColumn('conversations', 'buyer_read_message_id', watermark);
  if (!columns.seller_read_message_id) await query.addColumn('conversations', 'seller_read_message_id', watermark);

  // Earlier versions did not track which messages had been read.
  await query.sequelize.query(`
    UPDATE conversations AS conversation
    LEFT JOIN (
      SELECT conversation_id, MAX(id) AS latest_id FROM messages GROUP BY conversation_id
    ) AS history ON history.conversation_id = conversation.id
    SET conversation.buyer_read_message_id = COALESCE(conversation.buyer_read_message_id, history.latest_id, 0),
        conversation.seller_read_message_id = COALESCE(conversation.seller_read_message_id, history.latest_id, 0)
    WHERE conversation.buyer_read_message_id IS NULL OR conversation.seller_read_message_id IS NULL
  `);
}
