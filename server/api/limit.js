"use strict";
// Cognito asks here before it makes a new account. AWS charges for more than 10,000 active people a month and counts every
// sign-up, so a program that makes up people could cost money. So there are only so many a day, and so many in all.
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb"), { DynamoDBDocumentClient, UpdateCommand } = require("@aws-sdk/lib-dynamodb");
const { TABLE, A_DAY, IN_ALL } = process.env, table = DynamoDBDocumentClient.from(new DynamoDBClient({}));

async function count(sk, most, expires) {
  try {
    await table.send(new UpdateCommand({ TableName: TABLE, Key: { pk: "NEW", sk }, UpdateExpression: `ADD n :one${expires ? " SET expires = :e" : ""}`, ConditionExpression: "attribute_not_exists(n) OR n < :most", ExpressionAttributeValues: { ":one": 1, ":most": Number(most), ...(expires && { ":e": expires }) } }));
    return true;
  } catch (error) { if (error.name === "ConditionalCheckFailedException") return false; throw error; }
}
exports.handler = async (event) => {
  if (event.triggerSource !== "PreSignUp_SignUp") return event; // one that we make by hand
  // People see this text behind "PreSignUp failed with error".
  if (!await count(`day ${new Date().toISOString().slice(0, 10)}`, A_DAY, Math.floor(Date.now() / 1000) + 3 * 86400)) throw new Error("Too many new accounts today. Please try again tomorrow.");
  if (!await count("all", IN_ALL)) throw new Error("There is no room for new accounts at the moment.");
  return event;
};
