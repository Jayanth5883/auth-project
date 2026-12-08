
import { io } from "socket.io-client";

// Replace this with the accessToken received after login
const accessToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6NCwiZW1haWwiOiJtZUBnbWFpbC5jb20iLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjczMzc4MywiZXhwIjoxNzk2NzM3MzgzfQ.fZULWZb2lFWHbedg68L6xJMicQmtuF6FU12WxBl-W8E";

// Connect to Socket.IO server with JWT
const socket = io("https://auth-project-45lp.onrender.com", {
    auth: {
        token: accessToken
    }
});

socket.on("connect", () => {
    console.log("Connected successfully!");
    console.log("Socket ID:", socket.id);
});

socket.on("connect_error", (error) => {
    console.log("Connection rejected:", error.message);
});

socket.on("disconnect", (reason) => {
    console.log("Disconnected:", reason);
});


// LIsten for employee created 
socket.on("employee:created",(employee)=>{
    console.log("New employee notification recieved!");
    console.log(employee);
})

// Listen for employee update 
socket.on("employee:updated:",(employee)=>{
    console.log("Employee updated notification recieved !");
    console.log(employee);
});

// Listen for employee deletion 
socket.on("employee:deleted",(employeeId)=>{
    console.log("Employee deleted notification recieved!");
    console.log("Deleted employee ID:",employeeId);
})