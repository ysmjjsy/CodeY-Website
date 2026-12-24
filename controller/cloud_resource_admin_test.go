package controller

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service/cloudresource"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestCloudPlanImageAvailability(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	oldDB, oldConfig := model.DB, cloudresource.ActiveConfig()
	t.Cleanup(func() {
		model.DB = oldDB
		cloudresource.SetConfig(oldConfig)
		_ = sqlDB.Close()
	})
	model.DB = db
	require.NoError(t, db.AutoMigrate(&model.CloudNode{}, &model.CloudResourcePlan{}))
	cloudresource.SetConfig(cloudresource.Config{NodeSecret: "test-only"})

	router := gin.New()
	router.GET("/images", AdminListCloudImages)
	router.POST("/plans", AdminCreateCloudPlan)
	router.PUT("/plans/:id", AdminUpdateCloudPlan)
	router.PATCH("/plans/:id", AdminUpdateCloudPlan)
	request := func(method, path, body string, status int) *httptest.ResponseRecorder {
		t.Helper()
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		require.Equal(t, status, w.Code, w.Body.String())
		return w
	}
	addNode := func(images []string, status string, capacity int) *httptest.Server {
		t.Helper()
		payload, err := common.Marshal(gin.H{"success": true, "data": gin.H{"images": images}})
		require.NoError(t, err)
		node := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, "GET", r.Method)
			assert.Equal(t, "/v1/node/images", r.URL.Path)
			assert.Equal(t, "Bearer test-only", r.Header.Get("Authorization"))
			_, _ = w.Write(payload)
		}))
		t.Cleanup(node.Close)
		require.NoError(t, db.Create(&model.CloudNode{Name: node.URL, ApiUrl: node.URL, Status: status, Capacity: capacity}).Error)
		return node
	}

	assert.JSONEq(t, `{"success":true,"message":"","data":[]}`, request("GET", "/images", "", 200).Body.String())
	addNode([]string{}, "disabled", 3)
	addNode([]string{}, "enabled", 0)
	// Docker allows long repository names that exceed a plan's image limit.
	tooLong := "registry.example.com/" + strings.Repeat("d", 230) + ":latest"
	addNode([]string{"desktop:v1", "desktop:v2", tooLong}, "enabled", 3)
	addNode([]string{"desktop:v3", "desktop:v2", tooLong}, "enabled", 1)
	assert.JSONEq(t, `{"success":true,"message":"","data":["desktop:v2"]}`, request("GET", "/images", "", 200).Body.String())
	request("POST", "/plans", `{"name":"Desk","spec":{"image":"desktop:v1"}}`, 400)
	request("POST", "/plans", `{"name":"Desk","spec":{"image":""}}`, 400)
	request("POST", "/plans", `{"name":"Desk","spec":{"image":"desktop:v2"}}`, 200)
	request("PUT", "/plans/1", `{"spec":{"image":"other:latest"}}`, 400)
	request("PATCH", "/plans/1", `{"status":"listed"}`, 200)

	// Changes after the editor loaded cannot go live. A node outage must
	// not allow partial results or prevent an operator taking a plan down.
	third := addNode([]string{"desktop:v3"}, "enabled", 2)
	request("PATCH", "/plans/1", `{"status":"delisted"}`, 200)
	request("PATCH", "/plans/1", `{"status":"listed"}`, 400)
	third.Close()
	request("GET", "/images", "", 503)
	request("PUT", "/plans/1", `{"spec":{"image":"desktop:v2"}}`, 503)
	request("PATCH", "/plans/1", `{"status":"draft"}`, 200)
	var plan model.CloudResourcePlan
	require.NoError(t, db.First(&plan).Error)
	spec, err := plan.GetSpec()
	require.NoError(t, err)
	assert.Equal(t, "desktop:v2", spec.Image)
	assert.Equal(t, "draft", plan.Status)
}
