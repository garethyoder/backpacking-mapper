"use strict";
// Connects things.js with AWS.
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb"), { DynamoDBDocumentClient, QueryCommand, PutCommand, GetCommand, UpdateCommand, DeleteCommand, ScanCommand, BatchWriteCommand } = require("@aws-sdk/lib-dynamodb");
const { CognitoIdentityProviderClient, AdminDeleteUserCommand } = require("@aws-sdk/client-cognito-identity-provider"), { CognitoJwtVerifier } = require("aws-jwt-verify");
const { TABLE, POOL, CLIENT } = process.env, table = DynamoDBDocumentClient.from(new DynamoDBClient({})), people = new CognitoIdentityProviderClient({});
const verifier = CognitoJwtVerifier.create({ userPoolId: POOL, clientId: CLIENT, tokenUse: "access" });
const home = (person) => `U#${person}`;

async function rows(person, more) {
  const all = [];
  let from;
  do {
    const { Items, LastEvaluatedKey } = await table.send(new QueryCommand({ TableName: TABLE, ConsistentRead: true, KeyConditionExpression: "pk = :p AND begins_with(sk, :t)", ExpressionAttributeValues: { ":p": home(person), ":t": "T#" }, ExclusiveStartKey: from, ...more }));
    all.push(...Items); from = LastEvaluatedKey;
  } while (from);
  return all;
}
// The index has only the reviews that are out, so reading all of it is cheap.
const shown = ({ pk, ...row }) => ({ ...row, person: pk.slice(2) }), keyOf = (person, trail) => ({ pk: home(person), sk: `T#review#${trail}` });
const change = (person, trail, more) => table.send(new UpdateCommand({ TableName: TABLE, Key: keyOf(person, trail), ConditionExpression: "attribute_exists(pk)", ...more })).catch((error) => { if (error.name !== "ConditionalCheckFailedException") throw error; return {}; });
const db = {
  async ratings() {
    const all = [];
    let from;
    do {
      const { Items, LastEvaluatedKey } = await table.send(new ScanCommand({ TableName: TABLE, IndexName: "Reviews", ExclusiveStartKey: from }));
      all.push(...Items); from = LastEvaluatedKey;
    } while (from);
    return all;
  },
  // The newest first.
  reviews: async (trail) => (await table.send(new QueryCommand({ TableName: TABLE, IndexName: "Reviews", KeyConditionExpression: "trail = :t", ExpressionAttributeValues: { ":t": trail }, ScanIndexForward: false, Limit: 200 }))).Items.map(shown),
  putReview: (person, row) => table.send(new PutCommand({ TableName: TABLE, Item: { ...row, ...keyOf(person, row.id) } })),
  dropReview: (person, trail) => table.send(new DeleteCommand({ TableName: TABLE, Key: keyOf(person, trail) })),
  // Answers how many people have reported it by now.
  report: async (person, trail, by) => (await change(person, trail, { UpdateExpression: "ADD #r :by", ExpressionAttributeNames: { "#r": "reports" }, ExpressionAttributeValues: { ":by": new Set([by]) }, ReturnValues: "ALL_NEW" })).Attributes?.reports?.size ?? 0,
  // DynamoDB keeps words such as "hidden" for itself, so they need a stand-in.
  hide: (person, trail, why) => change(person, trail, { ExpressionAttributeNames: { "#h": "hidden", "#c": "checked" }, ...(why ? { UpdateExpression: "SET #h = :w REMOVE #c", ExpressionAttributeValues: { ":w": why } } : { UpdateExpression: "SET #c = :yes REMOVE #h", ExpressionAttributeValues: { ":yes": true } }) }),
  all: (person) => rows(person),
  async put(person, thing) {
    try {
      await table.send(new PutCommand({ TableName: TABLE, Item: { pk: home(person), sk: `T#${thing.type}#${thing.id}`, ...thing }, ConditionExpression: "attribute_not_exists(pk) OR changed < :c", ExpressionAttributeValues: { ":c": thing.changed } }));
      return true;
    } catch (error) { if (error.name === "ConditionalCheckFailedException") return false; throw error; }
  },
  isGone: async (person) => Boolean((await table.send(new GetCommand({ TableName: TABLE, Key: { pk: home(person), sk: "GONE" }, ConsistentRead: true }))).Item),
  markGone: (person, expires) => table.send(new PutCommand({ TableName: TABLE, Item: { pk: home(person), sk: "GONE", expires } })),
  async clear(person) {
    let left = (await rows(person, { ProjectionExpression: "pk, sk" })).map(({ pk, sk }) => ({ DeleteRequest: { Key: { pk, sk } } }));
    for (let n = 0; left.length; n++) {
      if (n > 200) throw new Error("NotCleared");
      const { UnprocessedItems } = await table.send(new BatchWriteCommand({ RequestItems: { [TABLE]: left.slice(0, 25) } }));
      left = [...(UnprocessedItems?.[TABLE] ?? []), ...left.slice(25)];
    }
  },
};
exports.handler = require("./things.js")({
  db,
  whoIs: async (token) => { const { sub, username, "cognito:groups": groups = [] } = await verifier.verify(token); return { person: sub, name: username, owner: groups.includes("owner") }; },
  forgetPerson: (name) => people.send(new AdminDeleteUserCommand({ UserPoolId: POOL, Username: name })).catch((error) => { if (error.name !== "UserNotFoundException") throw error; }),
});
