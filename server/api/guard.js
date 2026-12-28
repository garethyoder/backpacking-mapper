"use strict";
// Switches the accounts off when far too many requests come in, and on again the next morning. Otherwise a flood could cost
// money. The map itself does not need them: it goes on working, and what people change waits on their device.
const { LambdaClient, PutFunctionConcurrencyCommand } = require("@aws-sdk/client-lambda"), lambda = new LambdaClient({});
const USUAL = JSON.parse(process.env.USUAL); // how many copies of each function may run at once
exports.handler = async (event) => {
  const off = Boolean(event.Records); // an alarm. The clock sends none
  for (const [name, most] of Object.entries(USUAL)) await lambda.send(new PutFunctionConcurrencyCommand({ FunctionName: name, ReservedConcurrentExecutions: off ? 0 : most }));
  console.log(off ? "switched off" : "switched on");
};
