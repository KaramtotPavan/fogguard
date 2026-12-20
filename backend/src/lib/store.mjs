/**
 * Storage abstraction supporting both Amazon DynamoDB (AWS deployment)
 * and an in-memory TTL store (local dev & unit tests).
 */

const memoryTables = new Map();
let dynamoDocClientPromise = null;

function getMemoryTable(tableName) {
  if (!memoryTables.has(tableName)) {
    memoryTables.set(tableName, new Map());
  }
  return memoryTables.get(tableName);
}

function isExpired(item, nowSec) {
  return typeof item?.ttl === 'number' && item.ttl <= nowSec;
}

async function getDynamoClient() {
  if (!dynamoDocClientPromise) {
    dynamoDocClientPromise = (async () => {
      const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb');
      const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb');
      const client = new DynamoDBClient({});
      return DynamoDBDocumentClient.from(client);
    })();
  }
  return dynamoDocClientPromise;
}

export function isDynamoMode() {
  return process.env.STORAGE_MODE === 'dynamodb';
}

export async function putItem(tableName, pkValue, skName, skValue, item, nowSec = Math.floor(Date.now() / 1000)) {
  const record = { ...item, corridorId: pkValue, [skName]: skValue };
  if (isDynamoMode()) {
    const { PutCommand } = await import('@aws-sdk/lib-dynamodb');
    const doc = await getDynamoClient();
    await doc.send(new PutCommand({ TableName: tableName, Item: record }));
    return record;
  }

  const table = getMemoryTable(tableName);
  if (!table.has(pkValue)) {
    table.set(pkValue, new Map());
  }
  table.get(pkValue).set(skValue, record);
  // Prune expired records opportunistically on write
  for (const [key, val] of table.get(pkValue).entries()) {
    if (isExpired(val, nowSec)) {
      table.get(pkValue).delete(key);
    }
  }
  return record;
}

export async function getItem(tableName, pkValue, skName, skValue, nowSec = Math.floor(Date.now() / 1000)) {
  if (isDynamoMode()) {
    const { GetCommand } = await import('@aws-sdk/lib-dynamodb');
    const doc = await getDynamoClient();
    const res = await doc.send(
      new GetCommand({
        TableName: tableName,
        Key: { corridorId: pkValue, [skName]: skValue },
      })
    );
    return res.Item && !isExpired(res.Item, nowSec) ? res.Item : null;
  }

  const partition = getMemoryTable(tableName).get(pkValue);
  if (!partition) return null;
  const item = partition.get(skValue);
  if (!item || isExpired(item, nowSec)) {
    partition.delete(skValue);
    return null;
  }
  return item;
}

export async function queryByCorridor(tableName, pkValue, nowSec = Math.floor(Date.now() / 1000)) {
  if (isDynamoMode()) {
    const { QueryCommand } = await import('@aws-sdk/lib-dynamodb');
    const doc = await getDynamoClient();
    const res = await doc.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'corridorId = :cid',
        ExpressionAttributeValues: { ':cid': pkValue },
      })
    );
    return (res.Items || []).filter((item) => !isExpired(item, nowSec));
  }

  const partition = getMemoryTable(tableName).get(pkValue);
  if (!partition) return [];
  const active = [];
  for (const [key, item] of partition.entries()) {
    if (isExpired(item, nowSec)) {
      partition.delete(key);
    } else {
      active.push(item);
    }
  }
  return active;
}

export function clearMemoryStore() {
  memoryTables.clear();
}

export async function clearCorridorPartition(tableName, pkValue) {
  if (isDynamoMode()) {
    const items = await queryByCorridor(tableName, pkValue);
    if (!items.length) return 0;
    const { DeleteCommand } = await import('@aws-sdk/lib-dynamodb');
    const doc = await getDynamoClient();
    const skName = tableName.includes('vehicle') ? 'vehicleId' : 'hazardId';
    await Promise.all(
      items.map((item) =>
        doc.send(
          new DeleteCommand({
            TableName: tableName,
            Key: { corridorId: pkValue, [skName]: item[skName] },
          })
        )
      )
    );
    return items.length;
  }
  const table = getMemoryTable(tableName);
  const count = table.get(pkValue)?.size || 0;
  table.delete(pkValue);
  return count;
}
